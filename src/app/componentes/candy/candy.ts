import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductosServicio } from '../../services/productosServicio';
import { CompraServicio } from '../../services/compraServicio';

@Component({
  selector: 'app-candy',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './candy.html',
  styleUrl: './candy.css'
})
export class Candy implements OnInit {

  productosCandy: any[] = [];
  categoriaSeleccionada: string = 'Todos';
  categorias: string[] = ['Todos', 'Pochoclos', 'Bebidas', 'Otros'];
  modoCompra: boolean = false;

  constructor(
    private productosServicio: ProductosServicio,
    public compraServicio: CompraServicio,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    this.route.queryParamMap.subscribe(params => {
      this.modoCompra = params.get('modo') === 'compra';
    });

    try {
      const data = await this.productosServicio.getProductos();
      this.productosCandy = data || [];
      this.cdr.detectChanges();

    } catch (error) {
      console.error('Error al cargar productos:', error);
    }
  }

  get compraEnCurso(): boolean {
    const funcionId = Number(this.compraServicio.funcionId);

    return this.modoCompra &&
      Number.isInteger(funcionId) &&
      funcionId > 0 &&
      this.compraServicio.asientosSeleccionados.length > 0;
  }

  get ofertasSemanales(): any[] {
    return this.productosCandy.filter(
      p => p.combo_especial === true
    );
  }

  get productosFiltrados(): any[] {
    if (!this.productosCandy || this.productosCandy.length === 0) {
      return [];
    }

    if (this.categoriaSeleccionada === 'Todos') {
      return this.productosCandy;
    }

    return this.productosCandy.filter(p =>
      p.categoria?.toLowerCase().trim() ===
      this.categoriaSeleccionada.toLowerCase().trim()
    );
  }

  // ---------------- DESCUENTOS CANDY ----------------

  obtenerPrecioOriginal(producto: any): number {
    return Number(producto.precio) || 0;
  }

  obtenerPorcentajeDescuento(producto: any): number {
    return this.compraServicio
      .obtenerPorcentajeDescuentoProducto(producto);
  }

  obtenerPrecioFinal(producto: any): number {
    return this.compraServicio
      .obtenerPrecioFinalProducto(producto);
  }

  tieneDescuento(producto: any): boolean {
    return this.obtenerPorcentajeDescuento(producto) > 0;
  }

  obtenerAhorroProducto(producto: any): number {
    return this.obtenerPrecioOriginal(producto) -
      this.obtenerPrecioFinal(producto);
  }

  // ---------------- TOTALES DE LA COMPRA ----------------

  get cantidadEntradas(): number {
    return this.compraServicio.asientosSeleccionados.length;
  }

  get totalEntradas(): number {
    return this.compraServicio.asientosSeleccionados.reduce(
      (total, asiento) => total + Number(asiento.precio || 0),
      0
    );
  }

  get cantidadProductosCandy(): number {
    return this.productosCandy.reduce(
      (total, producto) =>
        total + this.obtenerCantidadCarrito(producto.id),
      0
    );
  }

  // Total Candy sin descuentos
  get totalCandyOriginal(): number {
    return this.productosCandy.reduce(
      (total, producto) =>
        total + (
          this.obtenerPrecioOriginal(producto) *
          this.obtenerCantidadCarrito(producto.id)
        ),
      0
    );
  }

  // Total Candy con descuentos aplicados
  get totalCandy(): number {
    return this.productosCandy.reduce(
      (total, producto) =>
        total + (
          this.obtenerPrecioFinal(producto) *
          this.obtenerCantidadCarrito(producto.id)
        ),
      0
    );
  }

  // Ahorro total en productos Candy
  get descuentoTotalCandy(): number {
    return Math.max(
      0,
      this.totalCandyOriginal - this.totalCandy
    );
  }

  get totalCompra(): number {
    return this.totalEntradas + this.totalCandy;
  }

  // ---------------- CARRITO ----------------

  agregarCandy(producto: any): void {
    if (!this.compraEnCurso) return;

    this.compraServicio.agregarProductoCandy(producto);
  }

  removerCandy(producto: any): void {
    if (!this.compraEnCurso) return;

    this.compraServicio.reducirProductoCandy(producto.id);
  }

  obtenerCantidadCarrito(productoId: any): number {
    return this.compraServicio.getCantidadProducto(productoId);
  }

  // ---------------- NAVEGACIÓN ----------------

  volverAButacas(): void {
    if (this.compraEnCurso) {
      this.router.navigate([
        '/sala',
        this.compraServicio.funcionId
      ]);
    } else {
      this.router.navigate(['/cartelera']);
    }
  }

  IrAlPago(): void {
    if (!this.compraEnCurso) return;

    this.router.navigate(['/pago']);
  }
}