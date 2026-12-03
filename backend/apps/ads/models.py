from django.conf import settings
from django.db import models


class AdPlacement(models.TextChoices):
    HOMEPAGE_BANNER = "HOMEPAGE_BANNER", "Homepage Banner"
    SEARCH_BANNER = "SEARCH_BANNER", "Search Page Banner"
    FEATURED_PROPERTY = "FEATURED_PROPERTY", "Featured Properties"
    PROJECT_PROMO = "PROJECT_PROMO", "Project Promotions"
    DISTRICT_AD = "DISTRICT_AD", "District-Specific Ad"
    CATEGORY_AD = "CATEGORY_AD", "Category-Specific Ad"
    AGENT_PROMO = "AGENT_PROMO", "Agent Promotion"
    BUILDER_PROMO = "BUILDER_PROMO", "Builder Promotion"
    MOBILE_APP = "MOBILE_APP", "Mobile App Placement"


class AdPackage(models.Model):
    name = models.CharField(max_length=150)
    placement = models.CharField(max_length=25, choices=AdPlacement.choices)
    duration_days = models.PositiveIntegerField(default=30)
    price_inr = models.DecimalField(max_digits=12, decimal_places=2)
    is_active = models.BooleanField(default=True)


class AdCampaign(models.Model):
    STATUS_CHOICES = [
        ("PENDING_APPROVAL", "Pending Admin Approval"),
        ("ACTIVE", "Active"),
        ("SUSPENDED", "Suspended"),
        ("EXPIRED", "Expired"),
    ]
    advertiser = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    package = models.ForeignKey(AdPackage, on_delete=models.PROTECT)
    title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=255, blank=True)
    target_url = models.CharField(max_length=300, blank=True)
    district_slug = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default="PENDING_APPROVAL")
    is_sponsored = models.BooleanField(default=True, editable=False)
    impressions = models.PositiveIntegerField(default=0)
    clicks = models.PositiveIntegerField(default=0)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

