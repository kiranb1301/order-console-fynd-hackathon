"""Seed script to populate the product catalogue with synthetic data."""
import os
import sys
import django

# Setup Django
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'orderconsole.settings')
django.setup()

from products.models import Product

PRODUCTS = [
    {
        'name': 'Wireless Mouse',
        'sku': 'WK-MOUSE-001',
        'description': 'Ergonomic wireless mouse with USB receiver',
        'price': 29.99,
        'stock_level': 50,
        'is_active': True,
    },
    {
        'name': 'Mechanical Keyboard',
        'sku': 'MK-KBD-002',
        'description': 'Blue switch mechanical keyboard with RGB backlight',
        'price': 89.99,
        'stock_level': 25,
        'is_active': True,
    },
    {
        'name': 'USB-C Hub',
        'sku': 'USB-HUB-003',
        'description': '7-in-1 USB-C hub with HDMI, USB-A, SD card slots',
        'price': 45.00,
        'stock_level': 0,  # OUT OF STOCK
        'is_active': True,
    },
    {
        'name': 'Webcam 1080p',
        'sku': 'WC-CAM-004',
        'description': 'Full HD 1080p webcam with built-in microphone',
        'price': 79.99,
        'stock_level': 15,
        'is_active': True,
    },
    {
        'name': 'Laptop Stand',
        'sku': 'LS-STAND-005',
        'description': 'Aluminum adjustable laptop stand for ergonomic viewing',
        'price': 39.99,
        'stock_level': 30,
        'is_active': True,
    },
]


def seed():
    """Create products in the database."""
    count = 0
    for product_data in PRODUCTS:
        product, created = Product.objects.get_or_create(
            sku=product_data['sku'],
            defaults=product_data,
        )
        if created:
            count += 1
            print(f"Created: {product.name} (SKU: {product.sku}) - Stock: {product.stock_level}")
        else:
            print(f"Already exists: {product.name} (SKU: {product.sku})")
    
    print(f"\nSeeded {count} new products. Total products: {Product.objects.count()}")


if __name__ == '__main__':
    seed()