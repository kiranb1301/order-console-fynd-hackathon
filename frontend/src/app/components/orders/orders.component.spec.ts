import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrdersComponent } from './orders.component';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ApiService } from '../../services/api.service';
import { ORDER_STATUS_LABELS } from '../../models/order';

describe('OrdersComponent', () => {
  let component: OrdersComponent;
  let fixture: ComponentFixture<OrdersComponent>;
  let httpMock: HttpTestingController;

  const mockOrders = [
    {
      id: 1, reference: 'ORD-000001', status: 'PLACED', status_display: 'Placed',
      total_amount: '59.98', created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z', item_count: 2
    },
    {
      id: 2, reference: 'ORD-000002', status: 'SHIPPED', status_display: 'Shipped',
      total_amount: '89.99', created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z', item_count: 1
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrdersComponent, HttpClientTestingModule],
      providers: [ApiService],
    });
    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load orders on init', () => {
    fixture.detectChanges();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/');
    expect(req.request.method).toBe('GET');
    req.flush({ orders: mockOrders });
    expect(component.orders.length).toBe(2);
  });

  it('should filter orders by search term', (done) => {
    component.searchTerm = 'ORD-000001';
    component.onSearch();
    // Component debounces search input by 300ms; wait it out with real timers.
    setTimeout(() => {
      const req = httpMock.expectOne('http://localhost:8000/api/orders/?search=ORD-000001');
      req.flush({ orders: [mockOrders[0]] });
      expect(component.orders.length).toBe(1);
      expect(component.orders[0].reference).toBe('ORD-000001');
      done();
    }, 350);
  });

  it('should filter orders by status', () => {
    component.statusFilter = 'SHIPPED';
    component.onStatusChange();
    const req = httpMock.expectOne('http://localhost:8000/api/orders/?status=SHIPPED');
    req.flush({ orders: [mockOrders[1]] });
    expect(component.orders.length).toBe(1);
    expect(component.orders[0].status).toBe('SHIPPED');
  });

  it('should cancel a PLACED order', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.cancelOrder(1);
    const req = httpMock.expectOne('http://localhost:8000/api/orders/1/cancel/');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 1, reference: 'ORD-000001', status: 'CANCELLED', status_display: 'Cancelled', total_amount: '59.98', created_at: '', updated_at: '', item_count: 2 });
    expect(component.successMessage).toContain('cancelled');
    // cancelOrder() reloads the list on success
    httpMock.expectOne('http://localhost:8000/api/orders/').flush({ orders: mockOrders });
  });

  it('should not cancel order when user declines confirm', () => {
    spyOn(window, 'confirm').and.returnValue(false);
    component.cancelOrder(1);
    httpMock.expectNone('http://localhost:8000/api/orders/1/cancel/');
    expect(component.successMessage).toBeNull();
    expect(component.errorMessage).toBeNull();
  });

  it('canCancel should return true for PLACED and PACKED', () => {
    expect(component.canCancel('PLACED')).toBeTrue();
    expect(component.canCancel('PACKED')).toBeTrue();
    expect(component.canCancel('SHIPPED')).toBeFalse();
    expect(component.canCancel('CANCELLED')).toBeFalse();
  });

  it('statusLabels should map statuses correctly', () => {
    expect(ORDER_STATUS_LABELS['PLACED']).toBe('Placed');
    expect(ORDER_STATUS_LABELS['SHIPPED']).toBe('Shipped');
  });
});
