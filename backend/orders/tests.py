import json
import threading
import unittest
from django.db import connection
from django.test import TestCase, TransactionTestCase, Client
from django.core.exceptions import ValidationError
from products.models import Product
from .models import Order


def create_product(sku, name, stock, price='10.00'):
    return Product.objects.create(
        sku=sku, name=name, price=price, stock_level=stock, is_active=True
    )


def place_order(client, items):
    return client.post(
        '/api/orders/create/',
        data=json.dumps({'items': items}),
        content_type='application/json',
    )


class OrderCreationTests(TestCase):
    def setUp(self):
        self.product_a = create_product('SKU-A', 'Product A', 5, price='10.00')
        self.product_b = create_product('SKU-B', 'Product B', 0, price='20.00')  # out of stock
        self.product_c = create_product('SKU-C', 'Product C', 3, price='7.50')

    def test_successful_placement_creates_order_and_deducts_stock(self):
        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': 2},
            {'product_id': self.product_c.id, 'quantity': 1},
        ])
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertEqual(body['status'], 'PLACED')
        self.assertEqual(body['total_amount'], '27.50')  # 2*10 + 1*7.50
        self.assertTrue(body['reference'].startswith('ORD-'))

        order = Order.objects.get(reference=body['reference'])
        self.assertEqual(order.items.count(), 2)
        self.assertEqual(order.total_amount, 27.50)

        self.product_a.refresh_from_db()
        self.product_c.refresh_from_db()
        self.assertEqual(self.product_a.stock_level, 3)  # 5 - 2
        self.assertEqual(self.product_c.stock_level, 2)  # 3 - 1
        self.assertTrue(order._stock_deducted)

    def test_insufficient_stock_rejects_whole_order_and_leaves_stock_untouched(self):
        # Product A has 5, Product B has 0. Order 2x A + 1x B must fail entirely.
        before_a = self.product_a.stock_level
        before_b = self.product_b.stock_level
        before_order_count = Order.objects.count()

        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': 2},
            {'product_id': self.product_b.id, 'quantity': 1},
        ])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn('Insufficient stock', response.json()['error'])

        self.assertEqual(Order.objects.count(), before_order_count)  # no order created
        self.product_a.refresh_from_db()
        self.product_b.refresh_from_db()
        self.assertEqual(self.product_a.stock_level, before_a)  # still 5
        self.assertEqual(self.product_b.stock_level, before_b)  # still 0

    def test_out_of_stock_product_cannot_be_ordered(self):
        response = place_order(self.client, [
            {'product_id': self.product_b.id, 'quantity': 1},
        ])
        self.assertEqual(response.status_code, 400)
        self.assertIn('Insufficient stock', response.json()['error'])
        self.assertEqual(Order.objects.count(), 0)
        self.product_b.refresh_from_db()
        self.assertEqual(self.product_b.stock_level, 0)

    def test_unknown_product_is_rejected(self):
        response = place_order(self.client, [
            {'product_id': 99999, 'quantity': 1},
        ])
        self.assertEqual(response.status_code, 400)
        self.assertIn('does not exist', response.json()['error'])
        self.assertEqual(Order.objects.count(), 0)

    def test_empty_items_are_rejected(self):
        response = place_order(self.client, [])
        self.assertEqual(response.status_code, 400)

    def test_invalid_quantity_is_rejected(self):
        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': 0},
        ])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)

    def test_duplicate_product_ids_aggregate_before_stock_check(self):
        # Product A has 5 units. Requesting 3 + 3 = 6 must fail as insufficient.
        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': 3},
            {'product_id': self.product_a.id, 'quantity': 3},
        ])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn('Insufficient stock', response.json()['error'])
        self.product_a.refresh_from_db()
        self.assertEqual(self.product_a.stock_level, 5)  # unchanged
        self.assertEqual(Order.objects.count(), 0)

    def test_quantity_boolean_true_is_rejected(self):
        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': True},
        ])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Order.objects.count(), 0)

    def test_quantity_decimal_is_rejected(self):
        response = place_order(self.client, [
            {'product_id': self.product_a.id, 'quantity': 2.5},
        ])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Order.objects.count(), 0)

    def test_missing_product_id_returns_400_not_500(self):
        response = place_order(self.client, [
            {'quantity': 1},
        ])
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Order.objects.count(), 0)

    def test_items_must_be_a_list_not_an_object(self):
        response = self.client.post(
            '/api/orders/create/',
            data=json.dumps({'items': {'product_id': 1, 'quantity': 1}}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Order.objects.count(), 0)

    def test_non_object_body_returns_400(self):
        response = self.client.post(
            '/api/orders/create/',
            data=json.dumps([1, 2, 3]),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Order.objects.count(), 0)


class OrderTransitionTests(TestCase):
    def setUp(self):
        self.product = create_product('SKU-X', 'Product X', 10, price='4.00')
        response = place_order(self.client, [
            {'product_id': self.product.id, 'quantity': 2},
        ])
        self.order = Order.objects.get(reference=response.json()['reference'])

    def test_valid_transition_placed_to_packed(self):
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'PACKED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'PACKED')

    def test_valid_transition_packed_to_shipped(self):
        self.order.transition_to(Order.STATUS_PACKED)
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'SHIPPED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'SHIPPED')

    def test_skipped_transition_placed_to_shipped_is_rejected(self):
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'SHIPPED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'PLACED')

    def test_shipped_order_has_no_valid_transitions(self):
        self.order.transition_to(Order.STATUS_PACKED)
        self.order.transition_to(Order.STATUS_SHIPPED)
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'PACKED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'SHIPPED')

    def test_transition_to_cancelled_is_rejected_use_cancel_endpoint(self):
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'CANCELLED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('cancel endpoint', response.json()['error'])
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'PLACED')

    def test_transition_unknown_order_returns_404(self):
        response = self.client.post(
            '/api/orders/99999/transition/',
            data=json.dumps({'status': 'PACKED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 404)

    def test_transition_from_cancelled_is_rejected(self):
        self.client.post(f'/api/orders/{self.order.id}/cancel/')
        response = self.client.post(
            f'/api/orders/{self.order.id}/transition/',
            data=json.dumps({'status': 'PACKED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400, response.content)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'CANCELLED')


class OrderCancellationTests(TestCase):
    def setUp(self):
        self.product = create_product('SKU-Y', 'Product Y', 5, price='6.00')
        response = place_order(self.client, [
            {'product_id': self.product.id, 'quantity': 2},
        ])
        self.order = Order.objects.get(reference=response.json()['reference'])
        self.product.refresh_from_db()
        self.stock_after_placement = self.product.stock_level  # 3

    def test_cancel_from_placed_restores_stock(self):
        response = self.client.post(f'/api/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 200, response.content)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'CANCELLED')

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 5)  # restored to original

    def test_cancel_from_packed_restores_stock(self):
        self.order.transition_to(Order.STATUS_PACKED)
        response = self.client.post(f'/api/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'CANCELLED')
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 5)

    def test_repeated_cancellation_does_not_increase_stock(self):
        self.client.post(f'/api/orders/{self.order.id}/cancel/')
        self.product.refresh_from_db()
        stock_after_first_cancel = self.product.stock_level  # 5

        response = self.client.post(f'/api/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 400)
        self.assertIn('cancel', response.json()['error'].lower())

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, stock_after_first_cancel)

    def test_cancel_rejected_from_shipped(self):
        self.order.transition_to(Order.STATUS_PACKED)
        self.order.transition_to(Order.STATUS_SHIPPED)
        response = self.client.post(f'/api/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'SHIPPED')
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, self.stock_after_placement)

    def test_cancel_unknown_order_returns_404(self):
        response = self.client.post('/api/orders/99999/cancel/')
        self.assertEqual(response.status_code, 404)

    def test_order_detail_after_cancellation_keeps_items_and_total(self):
        self.client.post(f'/api/orders/{self.order.id}/cancel/')
        response = self.client.get(f'/api/orders/{self.order.id}/')
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data['status'], 'CANCELLED')
        self.assertEqual(data['status_display'], 'Cancelled')
        self.assertEqual(len(data['items']), 1)
        item = data['items'][0]
        self.assertEqual(item['product_name'], 'Product Y')
        self.assertEqual(item['quantity'], 2)
        self.assertEqual(item['subtotal'], '12.00')
        self.assertEqual(data['total_amount'], '12.00')


class OrderListAndDetailTests(TestCase):
    def setUp(self):
        self.product = create_product('SKU-Z', 'Product Z', 10, price='5.00')
        place_order(self.client, [{'product_id': self.product.id, 'quantity': 2}])
        placed_ref = Order.objects.first().reference
        self.order_placed = Order.objects.get(reference=placed_ref)

        second = Product.objects.create(
            sku='SKU-Z2', name='Product Z2', price='5.00', stock_level=10, is_active=True
        )
        place_order(self.client, [{'product_id': second.id, 'quantity': 1}])
        self.order_placed.transition_to(Order.STATUS_PACKED)
        self.order_placed.transition_to(Order.STATUS_SHIPPED)

    def test_order_list_returns_all_orders(self):
        response = self.client.get('/api/orders/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()['orders']), 2)

    def test_order_list_search_by_reference(self):
        response = self.client.get(f'/api/orders/?search={self.order_placed.reference[-4:]}')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()['orders']), 1)
        self.assertEqual(response.json()['orders'][0]['reference'], self.order_placed.reference)

    def test_order_list_status_filter(self):
        response = self.client.get('/api/orders/?status=SHIPPED')
        self.assertEqual(response.status_code, 200)
        orders = response.json()['orders']
        self.assertEqual(len(orders), 1)
        self.assertEqual(orders[0]['status'], 'SHIPPED')

    def test_order_detail_contains_items_quantities_total_status(self):
        response = self.client.get(f'/api/orders/{self.order_placed.id}/')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['reference'], self.order_placed.reference)
        self.assertEqual(data['status'], 'SHIPPED')
        self.assertEqual(data['status_display'], 'Shipped')
        self.assertEqual(data['total_amount'], '10.00')
        self.assertEqual(len(data['items']), 1)
        item = data['items'][0]
        self.assertEqual(item['product_name'], 'Product Z')
        self.assertEqual(item['quantity'], 2)
        self.assertEqual(item['subtotal'], '10.00')

    def test_order_detail_unknown_order_returns_404(self):
        response = self.client.get('/api/orders/99999/')
        self.assertEqual(response.status_code, 404)

    def test_order_detail_after_transition_shows_updated_status(self):
        # Create a fresh PLACED order (order_placed is SHIPPED in this setUp).
        resp = place_order(self.client, [{'product_id': self.product.id, 'quantity': 1}])
        order = Order.objects.get(reference=resp.json()['reference'])
        response = self.client.post(
            f'/api/orders/{order.id}/transition/',
            data=json.dumps({'status': 'PACKED'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200, response.content)
        # P0 Bug 1: full order detail returned after transition.
        data = response.json()
        self.assertEqual(data['status'], 'PACKED')
        self.assertEqual(data['status_display'], 'Packed')
        self.assertEqual(len(data['items']), 1)
        self.assertEqual(data['items'][0]['product_name'], 'Product Z')
        self.assertEqual(data['total_amount'], '5.00')

        # Confirm a subsequent GET detail also returns the full order.
        detail = self.client.get(f'/api/orders/{order.id}/')
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()['status'], 'PACKED')


@unittest.skipIf(
    connection.vendor != 'mysql',
    'Concurrent-request guarantees require MySQL row-level locking; '
    'SQLite serialises writes at table level and has no select_for_update().',
)
class OrderConcurrencyTests(TransactionTestCase):
    """Test concurrent access to stock deduction and cancellation (MySQL only).

    TransactionTestCase (not TestCase) because TestCase wraps each test in a
    transaction that worker threads' separate connections cannot see, which
    breaks select_for_update() semantics under concurrency.
    """

    def setUp(self):
        self.product = Product.objects.create(
            sku='SKU-CONC', name='Concurrent Product', price='10.00',
            stock_level=5, is_active=True
        )

    def _place_order_concurrent(self, quantity, results, index):
        """Helper to place an order in a thread."""
        client = Client()
        try:
            response = client.post(
                '/api/orders/create/',
                data=json.dumps({'items': [{'product_id': self.product.id, 'quantity': quantity}]}),
                content_type='application/json',
            )
            results[index] = response
        finally:
            connection.close()

    def test_concurrent_order_placement_does_not_oversell_stock(self):
        # Product has 5 units. Two threads each try to order 3 units.
        # Only one should succeed; the other should get insufficient stock.
        results = {}
        threads = []
        for i in range(2):
            t = threading.Thread(target=self._place_order_concurrent, args=(3, results, i))
            threads.append(t)
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        responses = list(results.values())
        success_count = sum(1 for r in responses if r.status_code == 201)
        failure_count = sum(1 for r in responses if r.status_code == 400)

        self.assertEqual(success_count, 1, 'Exactly one order should succeed')
        self.assertEqual(failure_count, 1, 'Exactly one order should fail')

        # Stock should be 5 - 3 = 2, not negative
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 2)
        self.assertEqual(Order.objects.count(), 1)

    def _cancel_order_concurrent(self, order_id, results, index):
        """Helper to cancel an order in a thread."""
        client = Client()
        try:
            response = client.post(f'/api/orders/{order_id}/cancel/', content_type='application/json')
            results[index] = response
        finally:
            connection.close()

    def test_concurrent_cancellation_restores_stock_once(self):
        # Place an order for 2 units of a 5-stock product (stock becomes 3).
        place_order(self.client, [{'product_id': self.product.id, 'quantity': 2}])
        order = Order.objects.first()
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 3)

        # Two concurrent cancellation requests.
        results = {}
        threads = []
        for i in range(2):
            t = threading.Thread(target=self._cancel_order_concurrent, args=(order.id, results, i))
            threads.append(t)
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        responses = list(results.values())
        success_count = sum(1 for r in responses if r.status_code == 200)
        failure_count = sum(1 for r in responses if r.status_code == 400)

        self.assertEqual(success_count, 1, 'Exactly one cancellation should succeed')
        self.assertEqual(failure_count, 1, 'Exactly one cancellation should fail')

        # Stock should be restored exactly once: 3 + 2 = 5, not 7.
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_level, 5)

        order.refresh_from_db()
        self.assertEqual(order.status, 'CANCELLED')

    def test_concurrent_transitions_only_one_succeeds(self):
        place_order(self.client, [{'product_id': self.product.id, 'quantity': 1}])
        order = Order.objects.first()  # PLACED

        # Two concurrent transitions PLACED -> PACKED.
        results = {}
        threads = []
        for i in range(2):
            t = threading.Thread(
                target=self._transition_concurrent,
                args=(order.id, results, i),
            )
            threads.append(t)
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        responses = list(results.values())
        success_count = sum(1 for r in responses if r.status_code == 200)
        failure_count = sum(1 for r in responses if r.status_code == 400)

        self.assertEqual(success_count, 1, 'Exactly one transition should succeed')
        self.assertEqual(failure_count, 1, 'Exactly one transition should fail')

    def _transition_concurrent(self, order_id, results, index):
        client = Client()
        try:
            response = client.post(
                f'/api/orders/{order_id}/transition/',
                data=json.dumps({'status': 'PACKED'}),
                content_type='application/json',
            )
            results[index] = response
        finally:
            connection.close()

