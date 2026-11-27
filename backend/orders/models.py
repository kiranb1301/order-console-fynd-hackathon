import uuid
from django.db import models
from django.db import transaction
from django.core.exceptions import ValidationError
from products.models import Product


class Order(models.Model):
    """Order with status lifecycle: Placed -> Packed -> Shipped."""
    
    STATUS_PLACED = 'PLACED'
    STATUS_PACKED = 'PACKED'
    STATUS_SHIPPED = 'SHIPPED'
    STATUS_CANCELLED = 'CANCELLED'
    
    STATUS_CHOICES = [
        (STATUS_PLACED, 'Placed'),
        (STATUS_PACKED, 'Packed'),
        (STATUS_SHIPPED, 'Shipped'),
        (STATUS_CANCELLED, 'Cancelled'),
    ]
    
    VALID_TRANSITIONS = {
        STATUS_PLACED: [STATUS_PACKED, STATUS_CANCELLED],
        STATUS_PACKED: [STATUS_SHIPPED, STATUS_CANCELLED],
        STATUS_SHIPPED: [],
        STATUS_CANCELLED: [],
    }
    
    reference = models.CharField(max_length=20, unique=True, db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PLACED)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    _stock_deducted = models.BooleanField(default=False)
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.reference} - {self.status}"
    
    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = self.generate_reference()
        super().save(*args, **kwargs)
    
    @classmethod
    def generate_reference(cls):
        # Use UUID-based suffix to avoid race conditions on last-order lookups.
        unique = uuid.uuid4().hex[:6].upper()
        return f"ORD-{unique}"
    
    def can_transition_to(self, new_status):
        return new_status in self.VALID_TRANSITIONS.get(self.status, [])
    
    def transition_to(self, new_status):
        # Lock and recheck inside a transaction to prevent concurrent updates.
        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=self.pk)
            if not order.can_transition_to(new_status):
                raise ValidationError(
                    f"Invalid status transition from {order.status} to {new_status}."
                )
            old_status = order.status
            order.status = new_status
            order.save()
            return old_status
    
    def cancel(self):
        # Lock and recheck inside a transaction to prevent double-restore races.
        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=self.pk)
            if order.status not in [order.STATUS_PLACED, order.STATUS_PACKED]:
                raise ValidationError(
                    f"Cannot cancel order in {order.status} status."
                )
            order.status = order.STATUS_CANCELLED
            order.save()
            
            if order._stock_deducted:
                for item in order.items.all():
                    item.product.restore_stock(item.quantity)
    
    @classmethod
    def create_order(cls, items_data):
        with transaction.atomic():
            # Aggregate quantities by product ID so duplicates in the same request
            # are combined before any stock check or deduction.
            aggregated = {}
            for item_data in items_data:
                product_id = item_data['product_id']
                quantity = item_data.get('quantity')

                if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity < 1:
                    return None, (
                        f"Invalid quantity for product id {product_id}. "
                        "Quantity must be a positive integer."
                    )

                aggregated[product_id] = aggregated.get(product_id, 0) + quantity
            
            products_to_deduct = []
            total_amount = 0
            
            for product_id, quantity in aggregated.items():
                try:
                    product = Product.objects.select_for_update().get(id=product_id)
                except Product.DoesNotExist:
                    return None, f"Product with id {product_id} does not exist."
                
                if not product.is_active:
                    return None, f"Product {product.name} is not active."
                
                if not product.is_in_stock(quantity):
                    return None, (
                        f"Insufficient stock for {product.name}. "
                        f"Available: {product.stock_level}, Requested: {quantity}."
                    )
                
                products_to_deduct.append((product, quantity))
                total_amount += product.price * quantity
            
            order = cls.objects.create(
                status=cls.STATUS_PLACED,
                total_amount=total_amount,
                _stock_deducted=True,
            )
            
            for product, quantity in products_to_deduct:
                product.deduct_stock(quantity)
                OrderItem.objects.create(
                    order=order,
                    product=product,
                    quantity=quantity,
                    price=product.price,
                )
            
            return order, None


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name='items'
    )
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    
    class Meta:
        ordering = ['id']
    
    def __str__(self):
        return f"{self.quantity}x {self.product.name} in {self.order.reference}"
    
    @property
    def subtotal(self):
        return self.price * self.quantity
