from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from .models import Product


@csrf_exempt
@require_http_methods(["GET"])
def product_list(request):
    """Return list of all products with stock levels (no authentication required)."""
    products = Product.objects.all().values(
        'id', 'name', 'sku', 'description', 'price', 'stock_level', 'is_active'
    )
    return JsonResponse({'products': list(products)})


@csrf_exempt
@require_http_methods(["GET"])
def product_detail(request, product_id):
    """Return details of a single product."""
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return JsonResponse({'error': 'Product not found.'}, status=404)

    return JsonResponse({
        'id': product.id,
        'name': product.name,
        'sku': product.sku,
        'description': product.description,
        'price': str(product.price),
        'stock_level': product.stock_level,
        'is_active': product.is_active,
    })
