from django.contrib.gis.db import models


class District(models.Model):
    """Kerala's 14 revenue districts."""

    name_en = models.CharField(max_length=100, unique=True)
    name_ml = models.CharField(max_length=120, blank=True)
    name_hi = models.CharField(max_length=120, blank=True)
    slug = models.SlugField(unique=True)
    center = models.PointField(srid=4326, null=True, blank=True)

    class Meta:
        ordering = ["name_en"]

    def __str__(self) -> str:
        return self.name_en


class Taluk(models.Model):
    district = models.ForeignKey(District, on_delete=models.CASCADE, related_name="taluks")
    name_en = models.CharField(max_length=120)
    name_ml = models.CharField(max_length=140, blank=True)
    name_hi = models.CharField(max_length=140, blank=True)

    class Meta:
        unique_together = ("district", "name_en")
        ordering = ["name_en"]

    def __str__(self) -> str:
        return f"{self.name_en}, {self.district.name_en}"


class LocalBody(models.Model):
    BODY_TYPES = [
        ("CORPORATION", "Municipal Corporation"),
        ("MUNICIPALITY", "Municipality"),
        ("GRAMA_PANCHAYAT", "Grama Panchayat"),
    ]
    taluk = models.ForeignKey(Taluk, on_delete=models.CASCADE, related_name="local_bodies")
    name_en = models.CharField(max_length=150)
    name_ml = models.CharField(max_length=160, blank=True)
    body_type = models.CharField(max_length=20, choices=BODY_TYPES)

    class Meta:
        unique_together = ("taluk", "name_en")
        ordering = ["name_en"]

    def __str__(self) -> str:
        return f"{self.name_en} ({self.get_body_type_display()})"


class Locality(models.Model):
    """Granular neighborhood/village with PostGIS point and transliterated search aliases."""

    local_body = models.ForeignKey(LocalBody, on_delete=models.CASCADE, related_name="localities")
    name_en = models.CharField(max_length=150)
    name_ml = models.CharField(max_length=160, blank=True)
    name_hi = models.CharField(max_length=160, blank=True)
    aliases = models.CharField(
        max_length=300,
        blank=True,
        help_text="Comma-separated transliterated names (e.g. Cochin, Kochi, Ernakulam)",
    )
    pincode = models.CharField(max_length=10, blank=True)
    coordinates = models.PointField(srid=4326)

    class Meta:
        ordering = ["name_en"]

    def __str__(self) -> str:
        return f"{self.name_en} ({self.local_body.taluk.district.name_en})"

