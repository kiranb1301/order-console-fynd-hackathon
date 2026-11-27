from django.test import TestCase
from .models import Product


class ProductModelTests(TestCase):
    def setUp(self):
        self.product = Product.objects.create(
            name='Wireless Mouse',
            sku='WK-MOUSE-001',
            price=29.99,
            stock_level=5,
            is_active=True,
        )

    def test_is_in_stock(self):
        self.assertTrue(self.product.is_in_stock(5))
        self.assertFalse(self.product.is_in_stock(6))

    def test_deduct_stock(self):
        self.assertTrue(self.product.deduct_stock(2))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 3)

    def test_deduct_stock_insufficient(self):
        self.assertFalse(self.product.deduct_stock(6))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 5)

    def test_restore_stock(self):
        self.product.deduct_stock(2)
        self.product.restore_stock(2)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 5)


class ProductAPITests(TestCase):
    def setUp(self):
        Product.objects.create(
            name='USB-C Hub', sku='USB-HUB-003', price=45.00, stock_level=0, is_active=True
        )
        Product.objects.create(
            name='Webcam 1080p', sku='WC-CAM-004', price=79.99, stock_level=15, is_active=True
        )

    def test_product_list_includes_stock_levels(self):
        response = self.client.get('/api/products/')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data['products']), 2)
        stocks = {p['name']: p['stock_level'] for p in data['products']}
        self.assertEqual(stocks['USB-C Hub'], 0)  # out-of-stock item in catalogue
        self.assertEqual(stocks['Webcam 1080p'], 15)

    def test_product_detail(self):
        response = self.client.get('/api/products/1/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['sku'], 'USB-HUB-003')

    def test_product_detail_not_found(self):
        response = self.client.get('/api/products/999/')
        self.assertEqual(response.status_code, 404)
