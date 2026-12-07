# Generated manually for Batch 03.2. This migration is additive and does not
# classify or reassign existing business/customer/event relationships.
from django.db import migrations, models
import django.db.models.deletion
import apps.core.validators


class Migration(migrations.Migration):
    dependencies = [
        ("profiles", "0010_manageroperatingcity"),
    ]

    operations = [
        migrations.AddField(
            model_name="business",
            name="organization_type",
            field=models.CharField(
                choices=[
                    ("CUSTOMER_ORGANIZATION", "Corporate customer organization"),
                    ("EVENT_AGENCY", "Event agency"),
                    ("UNCLASSIFIED", "Unclassified"),
                ],
                db_index=True,
                default="UNCLASSIFIED",
                max_length=30,
            ),
        ),
        migrations.AddField(
            model_name="business",
            name="industry",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="business",
            name="company_size",
            field=models.CharField(
                blank=True,
                choices=[
                    ("1-10", "1–10"),
                    ("11-50", "11–50"),
                    ("51-200", "51–200"),
                    ("201-500", "201–500"),
                    ("501-1000", "501–1000"),
                    ("1000+", "1000+"),
                ],
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="business",
            name="website",
            field=models.URLField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="business",
            name="logo",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.AddField(
            model_name="business",
            name="pin_code",
            field=models.CharField(blank=True, max_length=6),
        ),
        migrations.AddField(
            model_name="business",
            name="locality",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="businessrepresentative",
            name="designation",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="businessrepresentative",
            name="department",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="customerprofile",
            name="business",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="customer_profiles",
                to="profiles.business",
            ),
        ),
        migrations.AlterField(
            model_name="customerprofile",
            name="pin_code",
            field=models.CharField(
                blank=True,
                default="",
                max_length=6,
                validators=[apps.core.validators.validate_pin_code],
            ),
        ),
        migrations.AlterField(
            model_name="customerprofile",
            name="locality",
            field=models.CharField(blank=True, default="", max_length=120),
        ),
        migrations.AlterField(
            model_name="customerprofile",
            name="city",
            field=models.CharField(blank=True, default="", max_length=80),
        ),
        migrations.AlterField(
            model_name="customerprofile",
            name="state",
            field=models.CharField(blank=True, default="", max_length=80),
        ),
        migrations.AddIndex(
            model_name="business",
            index=models.Index(
                fields=["organization_type", "is_active"], name="business_type_active_idx"
            ),
        ),
    ]
