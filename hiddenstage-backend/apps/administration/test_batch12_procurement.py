"""Discoverable entry point for the Batch 12 cross-module integration suite."""

from apps.integration.test_batch12_procurement import (
    Batch12PopulatedCommercialPerformanceTests,
    Batch12ProcurementIntegrationTests,
)
from apps.integration.test_batch12_security import Batch12PasswordChangeSessionTests

__all__ = [
    "Batch12PopulatedCommercialPerformanceTests",
    "Batch12ProcurementIntegrationTests",
    "Batch12PasswordChangeSessionTests",
]
