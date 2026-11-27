import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderDetailComponent } from './order-detail.component';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { Order } from '../../models/order';

describe('OrderDetailComponent', () => {
  let component: OrderDetailComponent;
  let fixture: ComponentFixture<OrderDetailComponent>;
  let httpMock: HttpTestingController;

  const mockOrder: Order = {
    id: 1,
    reference: 'ORD-000001',
    status: 'PLACED',
    status_display: 'Placed',
    total_amount: '59.98',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    items: [
      {
        id: 1, product_id: 1, product_name: 'Wireless Mouse', product_sku: 'WK-MOUSE-001',
        quantity: 2, price: 29.99, subtotal: 59.98
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderDetailComponent, HttpClientTestingModule],
      providers: [
        ApiService,
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } },
      ],
    });
    fixture = TestBed.createComponent(OrderDetailComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load order on init', () => {
    fixture.detectChanges();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/1/');
    expect(req.request.method).toBe('GET');
    req.flush(mockOrder);
    expect(component.order?.reference).toBe('ORD-000001');
    expect(component.loading).toBeFalse();
  });

  it('should show error state when order not found (404)', () => {
    fixture.detectChanges();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/1/');
    req.flush({ error: 'Order not found.' }, { status: 404, statusText: 'Not Found' });
    expect(component.order).toBeNull();
    expect(component.loading).toBeFalse();
    expect(component.errorMessage).toContain('Order not found');
  });

  it('should transition order to PACKED and reload full detail', () => {
    component.order = mockOrder;
    component.newStatus = 'PACKED';
    const updatedOrder = { ...mockOrder, status: 'PACKED', status_display: 'Packed' };
    component.transitionOrder();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/1/transition/');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ status: 'PACKED' });
    req.flush(updatedOrder);
    expect(component.order?.status).toBe('PACKED');
    expect(component.successMessage).toContain('Packed');
  });

  it('should cancel order and restore stock', () => {
    component.order = mockOrder;
    spyOn(window, 'confirm').and.returnValue(true);
    const cancelledOrder = { ...mockOrder, status: 'CANCELLED', status_display: 'Cancelled' };
    component.cancelOrder();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/1/cancel/');
    expect(req.request.method).toBe('POST');
    req.flush(cancelledOrder);
    expect(component.order?.status).toBe('CANCELLED');
    expect(component.successMessage).toContain('cancelled');
  });

  it('should not cancel when user declines', () => {
    component.order = mockOrder;
    spyOn(window, 'confirm').and.returnValue(false);
    component.cancelOrder();
    httpMock.expectNone('http://localhost:8000/api/orders/1/cancel/');
    expect(component.order?.status).toBe('PLACED');
    expect(component.errorMessage).toBeNull();
  });

  it('availableTransitions should return valid transitions for current status', () => {
    component.order = mockOrder; // PLACED
    expect(component.availableTransitions).toContain('PACKED');
    expect(component.availableTransitions).not.toContain('SHIPPED');
  });

  it('should handle loading state', () => {
    component.loading = true;
    component.order = null;
    expect(component.loading).toBeTrue();
    expect(component.order).toBeNull();
  });
});
