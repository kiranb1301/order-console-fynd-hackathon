from django.urls import path
from . import views

urlpatterns = [
    path('orders/', views.order_list, name='order-list'),
    path('orders/create/', views.order_create, name='order-create'),
    path('orders/<int:order_id>/', views.order_detail, name='order-detail'),
    path('orders/<int:order_id>/cancel/', views.order_cancel, name='order-cancel'),
    path('orders/<int:order_id>/transition/', views.order_transition, name='order-transition'),
]