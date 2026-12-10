"""Provider verification submission (PRD section 17)."""

from rest_framework.test import APIClient

from django.test import TestCase

from apps.accounts.models import Notification
from apps.administration.services import set_provider_verification
from apps.core.testutils import make_provider, make_user
from apps.profiles.models import ProviderProfile, VerificationStatus

SUBMIT = "/api/v1/me/provider-profile/verification/"


class ProviderVerificationSubmissionTests(TestCase):
    def setUp(self):
        self.provider = make_provider("verify-me@example.com", verified=False)
        self.profile = ProviderProfile.objects.get(user=self.provider)
        self.client = APIClient()
        self.client.force_authenticate(self.provider)

    def test_short_note_is_rejected(self):
        response = self.client.post(SUBMIT, {"note": "too short"}, format="json")
        self.assertEqual(response.status_code, 400, response.content)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.verification_status, VerificationStatus.UNVERIFIED)

    def test_manager_without_business_cannot_submit_for_review(self):
        self.profile.business = None
        self.profile.save(update_fields=["business"])
        response = self.client.post(
            SUBMIT,
            {"note": "GST registration and studio address evidence are ready for review."},
            format="json",
        )
        self.assertEqual(response.status_code, 400, response.content)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.verification_status, VerificationStatus.UNVERIFIED)

    def test_submission_moves_profile_to_pending_with_evidence(self):
        note = "GST registration, studio address proof and two client references attached."
        response = self.client.post(SUBMIT, {"note": note}, format="json")
        self.assertEqual(response.status_code, 200, response.content)

        self.profile.refresh_from_db()
        self.assertEqual(self.profile.verification_status, VerificationStatus.PENDING)
        self.assertEqual(self.profile.verification_note, note)
        self.assertIsNotNone(self.profile.verification_submitted_at)
        # Submitting never verifies the profile by itself.
        self.assertNotEqual(self.profile.verification_status, VerificationStatus.VERIFIED)

    def test_cannot_submit_twice_while_pending(self):
        note = "GST registration, studio address proof and two client references attached."
        self.assertEqual(self.client.post(SUBMIT, {"note": note}, format="json").status_code, 200)
        second = self.client.post(SUBMIT, {"note": note}, format="json")
        self.assertEqual(second.status_code, 409, second.content)

    def test_verified_profile_cannot_resubmit(self):
        note = "GST registration, studio address proof and two client references attached."
        self.client.post(SUBMIT, {"note": note}, format="json")
        set_provider_verification(
            actor=make_user("staff@example.com"),
            provider_id=self.profile.id,
            verification_status=VerificationStatus.VERIFIED,
            note="Documents checked.",
        )
        response = self.client.post(SUBMIT, {"note": note}, format="json")
        self.assertEqual(response.status_code, 409, response.content)

    def test_admin_decision_notifies_the_provider(self):
        staff = make_user("reviewer@example.com")
        set_provider_verification(
            actor=staff,
            provider_id=self.profile.id,
            verification_status=VerificationStatus.VERIFIED,
            note="Documents checked.",
        )
        self.assertTrue(
            Notification.objects.filter(
                user=self.provider, notification_type="VERIFICATION"
            ).exists()
        )
