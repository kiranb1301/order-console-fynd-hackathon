import json
import secrets
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from django.utils import timezone
from datetime import timedelta
from .models import AuthToken


def get_token_from_request(request):
    auth_header = request.META.get('HTTP_AUTHORIZATION', '')
    if auth_header.startswith('Bearer '):
        return auth_header[7:]
    return None


def require_auth(view_func):
    def wrapper(request, *args, **kwargs):
        token_key = get_token_from_request(request)
        if not token_key:
            return JsonResponse({'error': 'Authentication required. Please log in.'}, status=401)
        try:
            token = AuthToken.objects.select_related('user').get(token=token_key)
        except AuthToken.DoesNotExist:
            return JsonResponse({'error': 'Invalid or expired token. Please log in again.'}, status=401)
        if token.is_expired():
            token.delete()
            return JsonResponse({'error': 'Token expired. Please log in again.'}, status=401)
        request.user = token.user
        return view_func(request, *args, **kwargs)
    return wrapper


@csrf_exempt
@require_http_methods(["POST"])
def signup(request):
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, ValueError):
        return JsonResponse({'error': 'Invalid JSON.'}, status=400)
    username = body.get('username', '').strip()
    email = body.get('email', '').strip()
    password = body.get('password', '')
    first_name = body.get('first_name', '').strip()
    last_name = body.get('last_name', '').strip()
    if not username or not password:
        return JsonResponse({'error': 'Username and password are required.'}, status=400)
    if len(password) < 6:
        return JsonResponse({'error': 'Password must be at least 6 characters.'}, status=400)
    if User.objects.filter(username=username).exists():
        return JsonResponse({'error': 'Username already exists.'}, status=400)
    if email and User.objects.filter(email=email).exists():
        return JsonResponse({'error': 'Email already registered.'}, status=400)
    user = User.objects.create_user(
        username=username, email=email, password=password,
        first_name=first_name, last_name=last_name,
    )
    token = AuthToken.objects.create(
        user=user, token=secrets.token_hex(32),
        expires_at=timezone.now() + timedelta(days=7),
    )
    return JsonResponse({
        'id': user.id, 'username': user.username, 'email': user.email,
        'first_name': user.first_name, 'last_name': user.last_name,
        'token': token.token, 'message': 'Account created successfully.',
    }, status=201)


@csrf_exempt
@require_http_methods(["POST"])
def login(request):
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, ValueError):
        return JsonResponse({'error': 'Invalid JSON.'}, status=400)
    username = body.get('username', '').strip()
    password = body.get('password', '')
    if not username or not password:
        return JsonResponse({'error': 'Username and password are required.'}, status=400)
    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({'error': 'Invalid username or password.'}, status=401)
    if not user.is_active:
        return JsonResponse({'error': 'Account is disabled.'}, status=401)
    AuthToken.objects.filter(user=user).delete()
    token = AuthToken.objects.create(
        user=user, token=secrets.token_hex(32),
        expires_at=timezone.now() + timedelta(days=7),
    )
    return JsonResponse({
        'id': user.id, 'username': user.username, 'email': user.email,
        'first_name': user.first_name, 'last_name': user.last_name,
        'token': token.token, 'message': 'Login successful.',
    })


@csrf_exempt
@require_http_methods(["POST"])
def logout(request):
    token_key = get_token_from_request(request)
    if token_key:
        try:
            token = AuthToken.objects.get(token=token_key)
            token.delete()
        except AuthToken.DoesNotExist:
            pass
    return JsonResponse({'message': 'Logged out successfully.'})


@csrf_exempt
@require_http_methods(["GET"])
def me(request):
    token_key = get_token_from_request(request)
    if not token_key:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    try:
        token = AuthToken.objects.select_related('user').get(token=token_key)
    except AuthToken.DoesNotExist:
        return JsonResponse({'error': 'Invalid or expired token.'}, status=401)
    if token.is_expired():
        token.delete()
        return JsonResponse({'error': 'Token expired.'}, status=401)
    user = token.user
    return JsonResponse({
        'id': user.id, 'username': user.username, 'email': user.email,
        'first_name': user.first_name, 'last_name': user.last_name,
        'is_staff': user.is_staff,
    })