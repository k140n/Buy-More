from django.conf import settings
from django.contrib.gis.db import models

from apps.accounts.models import LanguageCode, Organization
from apps.locations.models import District, LocalBody, Locality, Taluk


class PropertyCategory(models.TextChoices):
    RESIDENTIAL = "RESIDENTIAL", "Residential"
    COMMERCIAL = "COMMERCIAL", "Commercial"
    LAND = "LAND", "Land"
    PROJECTS = "PROJECTS", "Projects"
    RENTAL = "RENTAL", "Rental Properties"


class TransactionType(models.TextChoices):
    SALE = "SALE", "Sale"
    RENT = "RENT", "Rent"
    LEASE = "LEASE", "Lease"


class ListingStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Approval"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    INFORMATION_REQUIRED = "INFORMATION_REQUIRED", "Information Required"
    APPROVED = "APPROVED", "Approved"
    PUBLISHED = "PUBLISHED", "Published"
    REJECTED = "REJECTED", "Rejected"
    SUSPENDED = "SUSPENDED", "Suspended"
    EXPIRED = "EXPIRED", "Expired"
    SOLD = "SOLD", "Sold"
    RENTED = "RENTED", "Rented"
    ARCHIVED = "ARCHIVED", "Archived"


class Property(models.Model):
    """Core property listing enforcing mandatory admin approval before public visibility."""

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="properties"
    )
    organization = models.ForeignKey(
        Organization, on_delete=models.SET_NULL, null=True, blank=True, related_name="properties"
    )
    category = models.CharField(max_length=20, choices=PropertyCategory.choices)
    transaction_type = models.CharField(
        max_length=15, choices=TransactionType.choices, default=TransactionType.SALE
    )
    status = models.CharField(
        max_length=25, choices=ListingStatus.choices, default=ListingStatus.DRAFT, db_index=True
    )

    # Kerala location hierarchy + PostGIS point
    district = models.ForeignKey(District, on_delete=models.PROTECT)
    taluk = models.ForeignKey(Taluk, on_delete=models.PROTECT, null=True, blank=True)
    local_body = models.ForeignKey(LocalBody, on_delete=models.PROTECT, null=True, blank=True)
    locality = models.ForeignKey(Locality, on_delete=models.PROTECT, null=True, blank=True)
    address_line = models.CharField(max_length=255, blank=True)
    coordinates = models.PointField(srid=4326, null=True, blank=True)

    # Pricing & specs
    price_inr = models.DecimalField(max_digits=14, decimal_places=2)
    area_sqft = models.PositiveIntegerField(null=True, blank=True)
    plot_cents = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    bedrooms = models.PositiveSmallIntegerField(null=True, blank=True)
    bathrooms = models.PositiveSmallIntegerField(null=True, blank=True)
    furnishing = models.CharField(max_length=30, default="Semi-Furnished", blank=True)
    facing = models.CharField(max_length=25, default="East", blank=True)
    possession_status = models.CharField(max_length=50, default="Ready to Move", blank=True)
    floor_info = models.CharField(max_length=60, default="", blank=True)
    parking_count = models.PositiveSmallIntegerField(default=1)
    road_width_ft = models.PositiveSmallIntegerField(null=True, blank=True)
    property_age = models.CharField(max_length=50, default="New Construction", blank=True)
    amenities = models.JSONField(default=list, blank=True)
    nearby_landmarks = models.JSONField(default=list, blank=True)

    # Compliance & promotions
    k_rera_number = models.CharField(max_length=100, blank=True)
    ownership_declared = models.BooleanField(default=False)
    is_featured = models.BooleanField(default=False)
    admin_feedback = models.TextField(blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_featured", "-created_at"]

    def __str__(self) -> str:
        loc = self.localized_contents.filter(language="en").first()
        return f"{loc.title if loc else self.id} ({self.status})"


class LocalizedPropertyContent(models.Model):
    """Stores separate EN/ML/HI property titles & descriptions preserving original user text."""

    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="localized_contents"
    )
    language = models.CharField(max_length=5, choices=LanguageCode.choices)
    title = models.CharField(max_length=220)
    description = models.TextField()
    is_original_user_text = models.BooleanField(default=True)

    class Meta:
        unique_together = ("property", "language")


class ListingApprovalHistory(models.Model):
    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="approval_history"
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    from_status = models.CharField(max_length=25, choices=ListingStatus.choices)
    to_status = models.CharField(max_length=25, choices=ListingStatus.choices)
    reason = models.TextField(blank=True)
    checklist_verified = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class PropertyDocument(models.Model):
    """Verification documents uploaded by property owners, brokers, or builders."""

    DOC_TYPES = [
        ("OWNERSHIP_DEED", "Ownership / Title Deed"),
        ("K_RERA_CERT", "K-RERA Registration Certificate"),
        ("ENCUMBRANCE_CERT", "Encumbrance Certificate (EC)"),
        ("SURVEY_SKETCH", "Survey Sketch / Location Plan"),
        ("TAX_RECEIPT", "Land / Building Tax Receipt"),
        ("OTHER", "Other Supporting Document"),
    ]
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="documents")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    doc_type = models.CharField(max_length=25, choices=DOC_TYPES, default="OTHER")
    file = models.FileField(upload_to="property_docs/%Y/%m/")
    notes = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class PropertyImage(models.Model):
    """Photo gallery entries for a property listing."""

    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="images")
    image_url = models.CharField(max_length=500)
    caption = models.CharField(max_length=150, blank=True)
    is_primary = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-is_primary", "sort_order", "id"]


class BuilderProject(models.Model):
    """Builder/Developer inventory hierarchy: Project -> Building -> Floor -> Unit."""

    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="projects"
    )
    name = models.CharField(max_length=220)
    k_rera_project_id = models.CharField(max_length=100)
    district = models.ForeignKey(District, on_delete=models.PROTECT)
    locality_name = models.CharField(max_length=150)
    possession_date = models.CharField(max_length=60, blank=True)
    is_approved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Building(models.Model):
    project = models.ForeignKey(BuilderProject, on_delete=models.CASCADE, related_name="buildings")
    name = models.CharField(max_length=120)


class Floor(models.Model):
    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="floors")
    floor_number = models.IntegerField()


class ProjectUnit(models.Model):
    UNIT_STATUS = [
        ("AVAILABLE", "Available"),
        ("ON_HOLD", "On Hold"),
        ("BOOKED", "Booked"),
        ("SOLD", "Sold"),
    ]
    floor = models.ForeignKey(Floor, on_delete=models.CASCADE, related_name="units")
    unit_code = models.CharField(max_length=30)
    bhk_label = models.CharField(max_length=40)
    area_sqft = models.PositiveIntegerField()
    price_inr = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=15, choices=UNIT_STATUS, default="AVAILABLE")

