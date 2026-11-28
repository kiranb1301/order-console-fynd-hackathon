import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CatalogueComponent } from './catalogue.component';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ApiService } from '../../services/api.service';
import { Product } from '../../models/product';

describe('CatalogueComponent', () => {
  let component: CatalogueComponent;
  let fixture: ComponentFixture<CatalogueComponent>;
  let httpMock: HttpTestingController;

  const mockProducts: Product[] = [
    {
      id: 1, name: 'Wireless Mouse', sku: 'WK-MOUSE-001', description: 'A mouse',
      price: 29.99, stock_level: 5, is_active: true
    },
    {
      id: 3, name: 'USB-C Hub', sku: 'USB-HUB-003', description: 'A hub',
      price: 45.00, stock_level: 0, is_active: true
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CatalogueComponent, HttpClientTestingModule],
      providers: [ApiService],
    });
    fixture = TestBed.createComponent(CatalogueComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load products on init', () => {
    fixture.detectChanges();
    const req = httpMock.expectOne('http://localhost:8000/api/products/');
    expect(req.request.method).toBe('GET');
    req.flush({ products: mockProducts });
    expect(component.products.length).toBe(2);
  });

  it('should add product to order', () => {
    component.products = mockProducts;
    component.quantities[1] = 2;
    component.addToOrder(mockProducts[0]);
    expect(component.orderItems.length).toBe(1);
    expect(component.orderItems[0].quantity).toBe(2);
  });

  it('should not add out-of-stock product', () => {
    component.products = mockProducts;
    component.quantities[3] = 1;
    component.addToOrder(mockProducts[1]); // USB-C Hub stock_level = 0
    expect(component.orderItems.length).toBe(0);
    expect(component.errorMessage).toContain('out of stock');
  });

  it('should not add more than remaining stock', () => {
    component.products = mockProducts;
    component.orderItems = [{ product: mockProducts[0], quantity: 3 }]; // already 3 in order
    component.quantities[1] = 3; // try to add 3 more = 6 total > 5 stock
    component.addToOrder(mockProducts[0]);
    expect(component.errorMessage).toContain('only');
  });

  it('should calculate order total', () => {
    component.orderItems = [
      { product: mockProducts[0], quantity: 2 }, // 2 * 29.99 = 59.98
      { product: mockProducts[1], quantity: 1 }, // 1 * 45.00 = 45.00
    ];
    expect(component.getOrderTotal()).toBeCloseTo(104.98, 2);
  });

  it('should show a loading state while products are being fetched', () => {
    fixture.detectChanges(); // ngOnInit -> loadProducts()
    expect(component.loading).toBeTrue();
    httpMock.expectOne('http://localhost:8000/api/products/').flush({ products: mockProducts });
    expect(component.loading).toBeFalse();
    expect(component.products.length).toBe(2);
  });

  it('should display an empty state when no products exist', () => {
    fixture.detectChanges();
    httpMock.expectOne('http://localhost:8000/api/products/').flush({ products: [] });
    expect(component.products.length).toBe(0);
    expect(component.loading).toBeFalse();
    expect(component.showEmptyState).toBeTrue();
  });

  it('should display an error and retry option when the API is unavailable', () => {
    fixture.detectChanges();
    httpMock.expectOne('http://localhost:8000/api/products/')
      .flush(null, { status: 0, statusText: 'Unknown Error' });
    expect(component.loadError).toContain('Cannot reach the API server');
    expect(component.loading).toBeFalse();
    expect(component.showEmptyState).toBeFalse();

    // Retry re-issues the request and recovers.
    component.retryLoadProducts();
    const retryReq = httpMock.expectOne('http://localhost:8000/api/products/');
    retryReq.flush({ products: mockProducts });
    expect(component.loadError).toBeNull();
    expect(component.products.length).toBe(2);
  });
});
