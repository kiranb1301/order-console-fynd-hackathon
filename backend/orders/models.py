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
        last = cls.objects.order_by('-id').first()
        if last:
            try:
                num = int(last.reference.split('-')[1]) + 1
            except (IndexError, ValueError):
                num = 1
        else:
            num = 1
        return f"ORD-{num:06d}"

    def can_transition_to(self, new_status):
        return new_status in self.VALID_TRANSITIONS.get(self.status, [])

    def transition_to(self, new_status):
        if not self.can_transition_to(new_status):
            raise ValidationError(
                f"Invalid status transition from {self.status} to {new_status}."
            )
        old_status = self.status
        self.status = new_status
        self.save()
        return old_status

    def cancel(self):
        if self.status not in [self.STATUS_PLACED, self.STATUS_PACKED]:
            raise ValidationError(
                f"Cannot cancel order in {self.status} status."
            )
        if self.status == self.STATUS_CANCELLED:
            raise ValidationError("Order is already cancelled.")
        
        with transaction.atomic():
            self.status = self.STATUS_CANCELLED
            self.save()
            
            if self._stock_deducted:
                for item in self.items.all():
                    item.product.restore_stock(item.quantity)

    @classmethod
    def create_order(cls, items_data):
        with transaction.atomic():
            products_to_deduct = []
            total_amount = 0
            
            for item_data in items_data:
                product_id = item_data['product_id']
                quantity = item_data.get('quantity')

                if not isinstance(quantity, int) or quantity < 1:
                    return None, (
                        f"Invalid quantity for product id {product_id}. "
                        "Quantity must be a positive integer."
                    )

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
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    
    class Meta:
        ordering = ['id']
    
    def __str__(self):
        return f"{self.quantity}x {self.product.name} in {self.order.reference}"
    
    @property
    def subtotal(self):
        return self.price * self.quantity