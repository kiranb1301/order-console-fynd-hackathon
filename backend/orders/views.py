import json
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.core.exceptions import ValidationError
from .models import Order
from products.models import Product


@csrf_exempt
@require_http_methods(["GET"])
def order_list(request):
    """Return list of orders with optional search and status filter."""
    orders = Order.objects.all().select_related().prefetch_related('items__product')

    # Search by reference
    search = request.GET.get('search', '')
    if search:
        orders = orders.filter(reference__icontains=search)

    # Status filter
    status = request.GET.get('status', '')
    if status:
        orders = orders.filter(status=status)

    data = []
    for order in orders:
        data.append({
            'id': order.id,
            'reference': order.reference,
            'status': order.status,
            'status_display': order.get_status_display(),
            'total_amount': str(order.total_amount),
            'created_at': order.created_at.isoformat(),
            'updated_at': order.updated_at.isoformat(),
            'item_count': order.items.count(),
        })

    return JsonResponse({'orders': data})


@csrf_exempt
@require_http_methods(["POST"])
def order_create(request):
    """Create a new order with multiple items.

    Expected JSON body:
    {
        "items": [
            {"product_id": 1, "quantity": 2},
            {"product_id": 2, "quantity": 1}
        ]
    }
    """
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, ValueError):
        return JsonResponse({'error': 'Invalid JSON.'}, status=400)

    items_data = body.get('items', [])

    if not items_data:
        return JsonResponse({'error': 'At least one item is required.'}, status=400)

    # Validate quantities up front (defensive; the model also validates).
    for item_data in items_data:
        quantity = item_data.get('quantity')
        if not isinstance(quantity, int) or quantity < 1:
            return JsonResponse(
                {'error': f'Invalid quantity {quantity!r}. Quantity must be a positive integer.'},
                status=400,
            )

    order, error = Order.create_order(items_data)

    if error:
        return JsonResponse({'error': error}, status=400)

    return JsonResponse({
        'id': order.id,
        'reference': order.reference,
        'status': order.status,
        'total_amount': str(order.total_amount),
        'message': 'Order created successfully.',
    }, status=201)


@csrf_exempt
@require_http_methods(["GET"])
def order_detail(request, order_id):
    """Return details of a single order including items."""
    try:
        order = Order.objects.prefetch_related('items__product').get(id=order_id)
    except Order.DoesNotExist:
        return JsonResponse({'error': 'Order not found.'}, status=404)

    items = []
    for item in order.items.all():
        items.append({
            'id': item.id,
            'product_id': item.product.id,
            'product_name': item.product.name,
            'product_sku': item.product.sku,
            'quantity': item.quantity,
            'price': str(item.price),
            'subtotal': str(item.subtotal),
        })

    return JsonResponse({
        'id': order.id,
        'reference': order.reference,
        'status': order.status,
        'status_display': order.get_status_display(),
        'total_amount': str(order.total_amount),
        'created_at': order.created_at.isoformat(),
        'updated_at': order.updated_at.isoformat(),
        'items': items,
    })


@csrf_exempt
@require_http_methods(["POST"])
def order_cancel(request, order_id):
    """Cancel an order (from Placed or Packed only) and restore stock exactly once."""
    try:
        order = Order.objects.get(id=order_id)
    except Order.DoesNotExist:
        return JsonResponse({'error': 'Order not found.'}, status=404)

    try:
        order.cancel()
    except ValidationError as e:
        return JsonResponse({'error': str(e)}, status=400)

    return JsonResponse({
        'id': order.id,
        'reference': order.reference,
        'status': order.status,
        'message': 'Order cancelled successfully. Stock restored.',
    })


@csrf_exempt
@require_http_methods(["POST"])
def order_transition(request, order_id):
    """Transition an order to a new fulfilment status.

    Expected JSON body:
    {
        "status": "PACKED"
    }

    Valid fulfilment transitions: PLACED -> PACKED -> SHIPPED.
    Cancellations are handled by the /cancel/ endpoint so stock is restored.
    """
    try:
        order = Order.objects.get(id=order_id)
    except Order.DoesNotExist:
        return JsonResponse({'error': 'Order not found.'}, status=404)

    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, ValueError):
        return JsonResponse({'error': 'Invalid JSON.'}, status=400)

    new_status = body.get('status', '')

    if not new_status:
        return JsonResponse({'error': 'Status is required.'}, status=400)

    # Cancellation must go through the cancel endpoint so stock is restored exactly once.
    if new_status == Order.STATUS_CANCELLED:
        return JsonResponse({
            'error': 'Use the cancel endpoint (POST /orders/{id}/cancel/) to cancel the order.'
        }, status=400)

    try:
        old_status = order.transition_to(new_status)
    except ValidationError as e:
        return JsonResponse({'error': str(e)}, status=400)

    return JsonResponse({
        'id': order.id,
        'reference': order.reference,
        'old_status': old_status,
        'new_status': order.status,
        'message': f'Order status changed from {old_status} to {order.status}.',
    })
