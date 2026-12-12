"""Administrative verification, moderation, configuration and audit tests."""

from django.test import TestCase
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.administration.models import AdminAuditAction, AdminAuditLog
from apps.commitments.services import accept_quotation
from apps.commitments.models import Commitment
from apps.core.testutils import (
    PASSWORD,
    invite_and_accept,
    make_customer,
    make_event,
    make_provider,
    submitted_quotation,
)
from apps.events.models import EventStatus
from apps.profiles.models import (
    Business,
    BusinessRepresentative,
    CustomerProfile,
    ProviderKind,
    ServiceCategory,
    VerificationStatus,
)
from apps.network.models import CommunicationReport
from apps.administration.services import get_overview_metrics
from apps.events.models import Event
from apps.invitations.models import Invitation, InvitationStatus
from apps.quotations.services import create_draft_revision
from apps.matching.services import public_agency_queryset


class AdminAuthorizationTests(TestCase):
    def setUp(self):
        self.customer = make_customer("cust@example.com")
        self.provider = make_provider("prov@example.com")
        self.admin = User.objects.create_superuser(
            email="admin@example.com", password=PASSWORD, full_name="Platform Admin"
        )
        self.admin.mark_email_verified()

    def test_non_staff_and_anonymous_cannot_access_admin_routes(self):
        endpoints = [
            "/api/v1/admin/overview/",
            "/api/v1/admin/users/",
            "/api/v1/admin/providers/",
            "/api/v1/admin/businesses/",
            "/api/v1/admin/events/",
            "/api/v1/admin/commitments/",
            "/api/v1/admin/categories/",
            "/api/v1/admin/audit/",
        ]
        anon = APIClient()
        cust_client = APIClient()
        cust_client.force_authenticate(self.customer)
        prov_client = APIClient()
        prov_client.force_authenticate(self.provider)

        for url in endpoints:
            self.assertIn(anon.get(url).status_code, (401, 403), url)
            self.assertEqual(cust_client.get(url).status_code, 403, url)
            self.assertEqual(prov_client.get(url).status_code, 403, url)

    def test_staff_user_can_access_overview_and_auth_me_exposes_staff_flags(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        me = client.get("/api/v1/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertTrue(me.data["is_staff"])
        self.assertTrue(me.data["is_superuser"])

        overview = client.get("/api/v1/admin/overview/")
        self.assertEqual(overview.status_code, 200)
        self.assertIn("metrics", overview.data)
        self.assertIn("recent_audit", overview.data)

    def test_unauthorized_mutations_leave_state_and_audit_unchanged(self):
        profile = self.provider.provider_profile
        before_status = profile.verification_status
        before_featured = profile.is_featured
        before_audits = AdminAuditLog.objects.count()
        client = APIClient()
        client.force_authenticate(self.customer)

        verification = client.post(
            f"/api/v1/admin/providers/{profile.id}/verification/",
            {"verification_status": VerificationStatus.REJECTED},
            format="json",
        )
        featured = client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )

        self.assertIn(verification.status_code, (401, 403))
        self.assertIn(featured.status_code, (401, 403))
        profile.refresh_from_db()
        self.assertEqual(profile.verification_status, before_status)
        self.assertEqual(profile.is_featured, before_featured)
        self.assertEqual(AdminAuditLog.objects.count(), before_audits)

    def test_admin_payloads_exclude_credentials_and_internal_secrets(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        response = client.get("/api/v1/admin/users/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        serialized = str(payload)
        self.assertNotIn("password", serialized.lower())
        self.assertNotIn("session", serialized.lower())
        self.assertNotIn("DATABASE_URL", serialized)


class Batch10AdministrationOperationalTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="batch10-admin@example.com",
            password=PASSWORD,
            full_name="Batch 10 Admin",
        )
        self.admin.mark_email_verified()
        self.customer = make_customer("batch10-customer@example.com")
        self.provider = make_provider("batch10-provider@example.com")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_customer_oversight_list_detail_and_procurement_counts(self):
        profile = CustomerProfile.objects.get(user=self.customer)
        profile.completed_at = profile.created_at
        profile.save(update_fields=["completed_at"])
        event = make_event(self.customer, submit=True)
        rows = self.client.get("/api/v1/admin/customers/")
        self.assertEqual(rows.status_code, 200, rows.content)
        self.assertTrue(any(row["id"] == str(profile.id) for row in rows.data))

        detail = self.client.get(f"/api/v1/admin/customers/{profile.id}/")
        self.assertEqual(detail.status_code, 200, detail.content)
        self.assertEqual(detail.data["organization_name"], "Test Customer Organization")
        self.assertEqual(detail.data["procurement"]["event_count"], 1)
        self.assertEqual(detail.data["procurement"]["submitted_event_count"], 1)

    def test_submitted_quotation_oversight_and_release_status(self):
        invite_and_accept(make_event(self.customer, submit=True), self.provider)
        event = make_event(self.customer, submit=True)
        invite_and_accept(event, self.provider)
        submitted_quotation(self.provider, event)

        rows = self.client.get("/api/v1/admin/quotations/")
        self.assertEqual(rows.status_code, 200, rows.content)
        self.assertTrue(any(row["revision_status"] == "SUBMITTED" for row in rows.data))

        release = self.client.get("/api/v1/admin/release-status/")
        self.assertEqual(release.status_code, 200, release.content)
        self.assertIn("public_features", release.data)
        self.assertFalse(release.data["public_features"]["automated_payments"])
        self.assertFalse(release.data["public_features"]["restricted_messaging"])

    def test_report_review_requires_dedicated_permissions(self):
        report = CommunicationReport.objects.create(
            reporter=self.customer,
            reported_user=self.provider,
            category="SPAM",
            description="Synthetic permission report",
        )

        staff_without_permission = User.objects.create_user(
            email="batch10-no-report-permission@example.com",
            password=PASSWORD,
            full_name="Staff Without Report Permission",
            role="CUSTOMER",
        )
        staff_without_permission.is_staff = True
        staff_without_permission.save(update_fields=["is_staff"])
        client = APIClient()
        client.force_authenticate(staff_without_permission)
        list_response = client.get("/api/v1/admin/reports/")
        review_response = client.post(
            f"/api/v1/admin/reports/{report.id}/review/",
            {"status": "IN_REVIEW", "outcome": "Under review"},
            format="json",
        )
        self.assertEqual(list_response.status_code, 403)
        self.assertEqual(review_response.status_code, 403)
        report.refresh_from_db()
        self.assertEqual(report.status, "OPEN")
        self.assertFalse(report.audit_entries.exists())

        viewer_permission = Permission.objects.get(
            codename="view_communicationreport"
        )
        staff_without_permission.user_permissions.add(viewer_permission)
        staff_without_permission = User.objects.get(pk=staff_without_permission.pk)
        for cache_name in ("_perm_cache", "_user_perm_cache", "_group_perm_cache"):
            if hasattr(staff_without_permission, cache_name):
                delattr(staff_without_permission, cache_name)
        self.assertTrue(
            staff_without_permission.has_perm("network.view_communicationreport")
        )
        viewer_client = APIClient()
        viewer_client.force_authenticate(staff_without_permission)
        self.assertEqual(viewer_client.get("/api/v1/admin/reports/").status_code, 200)
        review_response = viewer_client.post(
            f"/api/v1/admin/reports/{report.id}/review/",
            {"status": "IN_REVIEW", "outcome": "Under review"},
            format="json",
        )
        self.assertEqual(review_response.status_code, 403)
        report.refresh_from_db()
        self.assertEqual(report.status, "OPEN")

        reviewer_permission = Permission.objects.get(
            codename="change_communicationreport"
        )
        staff_without_permission.user_permissions.add(reviewer_permission)
        staff_without_permission = User.objects.get(pk=staff_without_permission.pk)
        for cache_name in ("_perm_cache", "_user_perm_cache", "_group_perm_cache"):
            if hasattr(staff_without_permission, cache_name):
                delattr(staff_without_permission, cache_name)
        self.assertTrue(
            staff_without_permission.has_perm("network.change_communicationreport")
        )
        reviewer_client = APIClient()
        reviewer_client.force_authenticate(staff_without_permission)
        review_response = reviewer_client.post(
            f"/api/v1/admin/reports/{report.id}/review/",
            {"status": "IN_REVIEW", "outcome": "Under review"},
            format="json",
        )
        self.assertEqual(review_response.status_code, 200, review_response.content)
        self.assertEqual(reviewer_client.get("/api/v1/admin/overview/").status_code, 403)
        report.refresh_from_db()
        self.assertEqual(report.status, "IN_REVIEW")
        self.assertEqual(report.reviewer_id, staff_without_permission.id)
        self.assertTrue(report.audit_entries.filter(action="STATUS_CHANGE").exists())

        provider_profile = self.provider.provider_profile
        previous_verification = provider_profile.verification_status
        unrelated_mutation = reviewer_client.post(
            f"/api/v1/admin/providers/{provider_profile.id}/verification/",
            {"verification_status": VerificationStatus.REJECTED},
            format="json",
        )
        self.assertEqual(unrelated_mutation.status_code, 403)
        provider_profile.refresh_from_db()
        self.assertEqual(provider_profile.verification_status, previous_verification)

        customer_denial = APIClient()
        customer_denial.force_authenticate(self.customer)
        self.assertEqual(customer_denial.get("/api/v1/admin/reports/").status_code, 403)

    def test_administration_has_no_customer_award_or_commitment_creation_endpoint(self):
        before = Commitment.objects.count()
        response = self.client.post(
            "/api/v1/admin/quotations/00000000-0000-0000-0000-000000000000/award/",
            {"requirement_ids": []},
            format="json",
        )
        self.assertIn(response.status_code, (404, 405))
        self.assertEqual(Commitment.objects.count(), before)

    def test_overview_metrics_use_distinct_organizations_and_procurement_grains(self):
        primary_profile = CustomerProfile.objects.get(user=self.customer)
        second_customer = User.objects.create_user(
            email="batch10-second-representative@example.com",
            password=PASSWORD,
            full_name="Second Representative",
            role=UserRole.CUSTOMER,
        )
        second_customer.mark_email_verified()
        CustomerProfile.objects.create(
            user=second_customer,
            business=primary_profile.business,
            pin_code="560001",
            locality="MG Road",
            city="Bengaluru",
            state="Karnataka",
        )
        BusinessRepresentative.objects.create(
            business=primary_profile.business,
            user=second_customer,
            role="ADDITIONAL",
            designation="Procurement",
            department="Operations",
        )

        event = make_event(self.customer, submit=True)
        invite_and_accept(event, self.provider)
        quotation = submitted_quotation(self.provider, event)
        commitment_event = make_event(self.customer, submit=True)
        invite_and_accept(commitment_event, self.provider)
        commitment_quotation = submitted_quotation(self.provider, commitment_event)
        commitment = accept_quotation(
            actor=self.customer,
            quotation_id=commitment_quotation.id,
            revision_id=commitment_quotation.current_revision.id,
            requirement_ids=[commitment_event.requirements.first().id],
        )

        metrics = get_overview_metrics()
        self.assertEqual(metrics["corporate_customers"]["accounts"], 3)
        self.assertEqual(metrics["corporate_customers"]["organizations"], 1)
        self.assertEqual(metrics["corporate_customers"]["email_verified_accounts"], 3)
        self.assertEqual(metrics["procurement"]["submitted_events"], 1)
        self.assertEqual(metrics["procurement"]["events_with_accepted_invitations"], 1)
        self.assertEqual(metrics["procurement"]["events_with_submitted_quotations"], 1)
        self.assertEqual(metrics["procurement"]["events_with_commitments"], 0)
        self.assertEqual(metrics["procurement"]["awarded_requirements"], 1)
        self.assertEqual(metrics["commitments"]["active_total_paise"], commitment.total_paise)

    def test_communication_report_review_preserves_audit(self):
        report = CommunicationReport.objects.create(
            reporter=self.customer,
            reported_user=self.provider,
            category="SPAM",
            description="Synthetic report",
        )
        response = self.client.post(
            f"/api/v1/admin/reports/{report.id}/review/",
            {"status": "IN_REVIEW", "outcome": "Under review"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        report.refresh_from_db()
        self.assertEqual(report.status, "IN_REVIEW")
        self.assertEqual(report.reviewer_id, self.admin.id)
        self.assertTrue(report.audit_entries.filter(action="STATUS_CHANGE").exists())

        resolved = self.client.post(
            f"/api/v1/admin/reports/{report.id}/review/",
            {"status": "RESOLVED", "outcome": "Verified and resolved"},
            format="json",
        )
        self.assertEqual(resolved.status_code, 200, resolved.content)


class AdminWorkflowTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="admin@example.com", password=PASSWORD, full_name="Platform Admin"
        )
        self.admin.mark_email_verified()
        self.customer = make_customer("cust@example.com")
        self.provider = make_provider("prov@example.com")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_featured_provider_eligibility_and_revocation_matrix(self):
        profile = self.provider.provider_profile

        eligible = self.client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(eligible.status_code, 200, eligible.content)
        profile.refresh_from_db()
        self.assertTrue(profile.is_featured)
        self.assertTrue(public_agency_queryset().filter(user_id=self.provider.id).exists())

        associated = make_provider("batch10-associated@example.com")
        associated_profile = associated.provider_profile
        associated_profile.kind = ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        associated_profile.save(update_fields=["kind"])
        associated_response = self.client.post(
            f"/api/v1/admin/providers/{associated_profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(associated_response.status_code, 400)
        associated_profile.refresh_from_db()
        self.assertFalse(associated_profile.is_featured)

        worker = make_provider("batch10-worker@example.com")
        worker_profile = worker.provider_profile
        worker_profile.kind = ProviderKind.WORKER
        worker_profile.save(update_fields=["kind"])
        worker_response = self.client.post(
            f"/api/v1/admin/providers/{worker_profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(worker_response.status_code, 400)

        inactive = make_provider("batch10-inactive@example.com")
        inactive_profile = inactive.provider_profile
        inactive.is_active = False
        inactive.save(update_fields=["is_active"])
        inactive_response = self.client.post(
            f"/api/v1/admin/providers/{inactive_profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(inactive_response.status_code, 400)

        unverified = make_provider("batch10-unverified@example.com")
        unverified_profile = unverified.provider_profile
        unverified_profile.verification_status = VerificationStatus.UNVERIFIED
        unverified_profile.save(update_fields=["verification_status"])
        unverified_response = self.client.post(
            f"/api/v1/admin/providers/{unverified_profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(unverified_response.status_code, 400)

        incomplete = make_provider("batch10-incomplete@example.com")
        incomplete_profile = incomplete.provider_profile
        incomplete_profile.completed_at = None
        incomplete_profile.save(update_fields=["completed_at"])
        incomplete_response = self.client.post(
            f"/api/v1/admin/providers/{incomplete_profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(incomplete_response.status_code, 400)

        profile.services.all().delete()
        profile.refresh_from_db()
        profile.is_featured = True
        profile.save(update_fields=["is_featured"])
        self.assertFalse(public_agency_queryset().filter(user_id=self.provider.id).exists())

        removal = self.client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": False},
            format="json",
        )
        self.assertEqual(removal.status_code, 200)
        profile.refresh_from_db()
        self.assertFalse(profile.is_featured)

    def test_customer_and_manager_cannot_feature_provider(self):
        profile = self.provider.provider_profile
        customer_client = APIClient()
        customer_client.force_authenticate(self.customer)
        customer_response = customer_client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertIn(customer_response.status_code, (401, 403))

        manager_client = APIClient()
        manager_client.force_authenticate(self.provider)
        manager_response = manager_client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertIn(manager_response.status_code, (401, 403))

    def test_associated_provider_cannot_be_featured_publicly(self):
        profile = self.provider.provider_profile
        profile.kind = ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        profile.verification_status = VerificationStatus.VERIFIED
        profile.save(update_fields=["kind", "verification_status"])
        response = self.client.post(
            f"/api/v1/admin/providers/{profile.id}/featured/",
            {"is_featured": True},
            format="json",
        )
        self.assertEqual(response.status_code, 400, response.content)
        profile.refresh_from_db()
        self.assertFalse(profile.is_featured)

    def test_provider_verification_updates_status_and_logs_audit(self):
        profile = self.provider.provider_profile
        res = self.client.post(
            f"/api/v1/admin/providers/{profile.id}/verification/",
            {"verification_status": VerificationStatus.VERIFIED, "note": "Documents checked"},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["verification_status"], VerificationStatus.VERIFIED)
        self.assertTrue(
            AdminAuditLog.objects.filter(
                action=AdminAuditAction.PROVIDER_VERIFICATION_UPDATED,
                target_id=str(profile.id),
            ).exists()
        )

    def test_user_moderation_and_self_lockout_guard(self):
        # Cannot deactivate self
        res_self = self.client.patch(
            f"/api/v1/admin/users/{self.admin.id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(res_self.status_code, 400)

        # Can deactivate another user and audit it
        res_other = self.client.patch(
            f"/api/v1/admin/users/{self.customer.id}/",
            {"is_active": False, "note": "Policy hold"},
            format="json",
        )
        self.assertEqual(res_other.status_code, 200, res_other.content)
        self.assertFalse(res_other.data["is_active"])
        self.assertTrue(
            AdminAuditLog.objects.filter(
                action=AdminAuditAction.USER_UPDATED, target_id=str(self.customer.id)
            ).exists()
        )

    def test_business_event_commitment_and_category_workflows(self):
        business = Business.objects.create(name="Studio One", city="Bengaluru", state="Karnataka")
        r_biz = self.client.patch(
            f"/api/v1/admin/businesses/{business.id}/",
            {"is_active": False, "note": "Paused"},
            format="json",
        )
        self.assertEqual(r_biz.status_code, 200)
        self.assertFalse(r_biz.data["is_active"])

        # Event withdrawal
        ev = make_event(self.customer, submit=True)
        r_wd = self.client.post(
            f"/api/v1/admin/events/{ev.id}/withdraw/",
            {"reason": "Duplicate listing"},
            format="json",
        )
        self.assertEqual(r_wd.status_code, 200)
        self.assertEqual(r_wd.data["status"], EventStatus.WITHDRAWN)

        # Commitment release
        ev2 = make_event(self.customer, submit=True)
        invite_and_accept(ev2, self.provider)
        q = submitted_quotation(self.provider, ev2)
        commit = accept_quotation(
            actor=self.customer,
            quotation_id=q.id,
            revision_id=q.current_revision.id,
            requirement_ids=[ev2.requirements.first().id],
        )
        r_rel = self.client.post(
            f"/api/v1/admin/commitments/{commit.id}/release/",
            {"reason": "Mutual cancellation via support"},
            format="json",
        )
        self.assertEqual(r_rel.status_code, 200)
        self.assertEqual(r_rel.data["status"], "RELEASED")

        # Category create & update
        r_cat = self.client.post(
            "/api/v1/admin/categories/",
            {"code": "lighting-rig", "name": "Lighting Rig", "sort_order": 50, "is_active": True},
            format="json",
        )
        self.assertEqual(r_cat.status_code, 201, r_cat.content)
        cat_id = r_cat.data["id"]
        r_cat_upd = self.client.patch(
            f"/api/v1/admin/categories/{cat_id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(r_cat_upd.status_code, 200)
        self.assertFalse(r_cat_upd.data["is_active"])
        self.assertFalse(ServiceCategory.objects.get(pk=cat_id).is_active)

        # Unified audit trail returns both admin and commitment entries
        r_audit = self.client.get("/api/v1/admin/audit/")
        self.assertEqual(r_audit.status_code, 200)
        sources = {row["source"] for row in r_audit.data}
        self.assertEqual(sources, {"admin", "commitments"})

    def test_triage_inbox_lists_open_event_requests_and_provider_cases(self):
        ev = make_event(self.customer, submit=True)
        profile = self.provider.provider_profile
        profile.verification_status = VerificationStatus.UNVERIFIED
        profile.save(update_fields=["verification_status"])
        r = self.client.get("/api/v1/admin/triage/")
        self.assertEqual(r.status_code, 200, r.content)
        types = {row["type"] for row in r.data}
        self.assertIn("event_request", types)
        self.assertIn("provider_verification", types)
        self.assertTrue(
            any(row["id"] == str(ev.id) and row["type"] == "event_request" for row in r.data)
        )
        self.assertTrue(
            any(row["id"] == str(profile.id) and row["type"] == "provider_verification" for row in r.data)
        )

    def test_triage_note_records_and_reloads_case_with_note(self):
        profile = self.provider.provider_profile
        r = self.client.post(
            f"/api/v1/admin/triage/provider_verification/{profile.id}/note/",
            {"triage_note": "Check identity docs before verifying", "note": "Internal: follow up by phone"},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["type"], "provider_verification")
        self.assertEqual(r.data["id"], str(profile.id))
        self.assertIn("Check identity docs before verifying", r.data["triage_note"])

        # JSON ``contains`` lookups are not supported on SQLite, so assert in Python
        # against the same row. This keeps the test portable across both backends.
        note_row = AdminAuditLog.objects.filter(
            action=AdminAuditAction.TRIAGE_NOTE_ADDED,
            target_type="provider_verification",
            target_id=str(profile.id),
        ).first()
        self.assertIsNotNone(note_row)
        self.assertIn("Check identity docs before verifying", note_row.metadata["triage_note"])
        self.assertIn("Internal: follow up by phone", note_row.note)

    def test_triage_note_rejects_unknown_case_type(self):
        r = self.client.post(
            "/api/v1/admin/triage/bad-type/ffffffff-ffff-ffff-ffff-ffffffffffff/note/",
            {"triage_note": "nope"},
            format="json",
        )
        self.assertEqual(r.status_code, 400, r.content)

    def test_triage_note_returns_404_for_missing_case(self):
        missing = "ffffffff-ffff-ffff-ffff-ffffffffffff"
        r = self.client.post(
            f"/api/v1/admin/triage/event_request/{missing}/note/",
            {"triage_note": "missing"},
            format="json",
        )
        self.assertEqual(r.status_code, 404, r.content)

    def test_non_staff_cannot_access_triage_endpoints(self):
        prov_client = APIClient()
        prov_client.force_authenticate(self.provider)
        self.assertIn(
            prov_client.get("/api/v1/admin/triage/").status_code,
            (401, 403),
        )
        self.assertIn(
            prov_client.post(
                f"/api/v1/admin/triage/provider_verification/{self.provider.provider_profile.id}/note/",
                {"triage_note": "nope"},
                format="json",
            ).status_code,
            (401, 403),
        )

