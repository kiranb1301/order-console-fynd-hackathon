"""Extra edge-case products for manual testing. Safe to re-run (skips existing SKUs)."""
import os
import sys
import django

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'orderconsole.settings')
django.setup()

from products.models import Product

# (name, sku, description, price, stock_level, is_active)
EXTRA = [
    ('Desk Lamp LED', 'DL-LAMP-006', 'Dimmable LED desk lamp (LOW STOCK: 3)', '24.50', 3, True),
    ('Limited Edition Mousepad', 'MP-LTD-007', 'Only one left (STOCK = 1)', '15.00', 1, True),
    ('HDMI Cable 2m', 'HD-CBL-008', 'Second out-of-stock item', '9.99', 0, True),
    ('27-inch 4K Monitor', 'MN-4K-009', 'Expensive item to test totals', '349.99', 8, True),
    ('Cable Organizer Clips (10 pack)', 'CO-CLIP-010', 'Cheap bulk item', '2.49', 200, True),
    ('USB Flash Drive 64GB', 'FD-64-011', 'Awkward decimal price for rounding checks', '12.35', 40, True),
    ('Ultra-Wide Curved Gaming Monitor Dual Arm Desk Mount With Cable Management',
     'MT-LONG-012',
     'Very long product name and description to test the card layout. ' * 3,
     '129.90', 12, True),
    ('Discontinued Headset', 'HS-OLD-013', 'Inactive product: should not be orderable', '59.00', 10, False),
]


def seed_extra():
    created = 0
    for name, sku, description, price, stock, active in EXTRA:
        _, was_created = Product.objects.get_or_create(
            sku=sku,
            defaults={
                'name': name,
                'description': description,
                'price': price,
                'stock_level': stock,
                'is_active': active,
            },
        )
        created += int(was_created)
        print(('Created: ' if was_created else 'Exists:  ') + f'{name} (SKU: {sku}) - Stock: {stock}')
    print(f'\nAdded {created} new products. Total products: {Product.objects.count()}')


if __name__ == '__main__':
    seed_extra()