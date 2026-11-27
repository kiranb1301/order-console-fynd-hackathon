from django.contrib import admin
from .models import Order, OrderItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ['product', 'quantity', 'price', 'subtotal']


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ['reference', 'status', 'total_amount', 'created_at', 'updated_at']
    list_filter = ['status', 'created_at']
    search_fields = ['reference']
    readonly_fields = ['reference', 'total_amount', 'created_at', 'updated_at']
    inlines = [OrderItemInline]