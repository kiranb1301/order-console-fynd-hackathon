from django.db import models
from django.utils import timezone


class Product(models.Model):
    """Product catalogue item with stock level."""
    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    stock_level = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.sku})"

    def is_in_stock(self, quantity=1):
        """Check if sufficient stock is available for the given quantity."""
        return self.stock_level >= quantity

    def deduct_stock(self, quantity):
        """Deduct stock. Returns True if successful, False if insufficient stock."""
        if self.stock_level < quantity:
            return False
        self.stock_level -= quantity
        self.save(update_fields=['stock_level', 'updated_at'])
        return True

    def restore_stock(self, quantity):
        """Restore previously deducted stock.

        Uses an atomic F() expression so a concurrent order placement that
        holds the product row lock cannot be overwritten (lost update).
        """
        Product.objects.filter(pk=self.pk).update(
            stock_level=models.F('stock_level') + quantity,
            updated_at=timezone.now(),
        )
        self.refresh_from_db()