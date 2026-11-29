import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { CompraServicio } from '../../services/compraServicio';
import { Butaca } from '../../models/butacaData';
import * as QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

@Component({
  selector: 'app-pago',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pago.html',
  styleUrl: './pago.css'
})
export class Pago implements OnInit {

  resumen: any = null;

  subtotalEntradas = 0;
  subtotalCandy = 0;
  subtotalCompra = 0;
  montoDescuento = 0;
  porcentajeDescuento = 0;
  mensajeDescuento = '';
  creditoAplicado = 0;
  totalPagar = 0;

  cargando = false;
  calculandoTotales = true;

  subtotalCandyOriginal = 0;
  descuentoCandy = 0;
  subtotalCompraOriginal = 0;

  // RF22 - Sistema de puntos
  puntosDisponibles = 0;
  puntosUsados = 0;
  puntosRestantes = 0;
  puntosGanados = 0;
  mensajeCanje = '';

  readonly precioEntradaBase = 25000;
  readonly precioEntradaVip = 65000;
  readonly precioEntradaDiscapacidad = 20000;

  mostrarModalQR = false;
  codigoQRTexto = '';
  qrImageUrl = '';

  constructor(
    public compraServicio: CompraServicio,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  get compraValida(): boolean {

    const funcionId = Number(
      this.compraServicio.funcionId
    );

    return Number.isInteger(funcionId) &&
      funcionId > 0 &&
      this.compraServicio.asientosSeleccionados.length > 0 &&
      !!this.compraServicio.peliculaSeleccionada;
  }

  get esUsuarioRegistrado(): boolean {

    return this.compraServicio.usuarioInfo.esRegistrado;

  }

  async ngOnInit(): Promise<void> {

    if (!this.compraValida) {

      this.router.navigate(['/cartelera']);
      return;

    }

    try {

      await this.compraServicio.cargarUsuarioCompra();

      this.resumen =
        this.compraServicio.getResumenCompra();

      this.puntosDisponibles =
        this.compraServicio.usuarioInfo.puntosDisponibles ?? 0;

      // Obtener descuento general una sola vez
      const descuento =
        await this.compraServicio.calcularPorcentajeDescuento();

      this.porcentajeDescuento =
        Number(descuento) || 0;

      if (
        !Number.isFinite(this.porcentajeDescuento) ||
        this.porcentajeDescuento < 0 ||
        this.porcentajeDescuento > 100
      ) {

        this.porcentajeDescuento = 0;

      }

      this.calcularTotales();

    } catch (error) {

      console.error(
        'Error al preparar la compra:',
        error
      );

      alert('No se pudo preparar la compra.');

      this.router.navigate(['/candy'], {
        queryParams: { modo: 'compra' }
      });

    } finally {

      this.calculandoTotales = false;
      this.cdr.detectChanges();

    }
  }

  // ==========================================
  // ENTRADAS Y PRODUCTOS
  // ==========================================

  esVip(asiento: any): boolean {

    const fila = asiento?.fila?.toUpperCase();

    return asiento?.esVip ||
      ['R', 'S', 'T'].includes(fila);

  }

  getPrecioEntrada(asiento: any): number {

    const fila =
      String(asiento?.fila ?? '').toUpperCase();

    const columna =
      Number(asiento?.columna);

    // Mismos precios que utiliza Supabase
    if (
      fila === 'J' &&
      columna >= 10 &&
      columna <= 20
    ) {

      return this.precioEntradaDiscapacidad;

    }

    if (['R', 'S', 'T'].includes(fila)) {

      return this.precioEntradaVip;

    }

    return this.precioEntradaBase;
  }

  getNombreCandy(item: any): string {

    return item?.producto?.nombre ||
      item?.nombre ||
      'Producto Candy';

  }

  getPrecioCandy(item: any): number {

    const producto = item?.producto || item;

    return this.compraServicio
      .obtenerPrecioFinalProducto(producto);

  }

  // ==========================================
  // RF22 - CANJE DE PUNTOS
  // ==========================================

  getPuntosCanjeEntrada(): number {

    return this.compraServicio
      .obtenerPuntosCanjeEntrada();

  }

  getPuntosCanjeCandy(item: any): number {

    const producto = item?.producto || item;

    return this.compraServicio
      .obtenerPuntosCanjeProducto(producto);

  }

  puedeCanjearEntrada(asiento: Butaca): boolean {

    if (
      !this.esUsuarioRegistrado ||
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) {

      return false;

    }

    // Permitir deshacer un canje seleccionado
    if (asiento.canjear) {

      return true;

    }

    return this.compraServicio.puedeCanjear(
      this.getPuntosCanjeEntrada()
    );
  }

  cambiarCanjeEntrada(
    asiento: Butaca,
    canjear: boolean
  ): void {

    if (
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) return;

    this.mensajeCanje = '';

    const resultado =
      this.compraServicio.cambiarCanjeAsiento(
        asiento,
        canjear
      );

    if (!resultado) {

      this.mensajeCanje =
        'No tenés puntos suficientes o la entrada no admite canje.';

    }

    this.calcularTotales();
  }

  getCantidadCanjeCandy(item: any): number {

    return Number(item?.cantidadCanje) || 0;

  }

  getCantidadAbonadaCandy(item: any): number {

    return Math.max(
      0,
      Number(item.cantidad) -
      this.getCantidadCanjeCandy(item)
    );

  }

  puedeAumentarCanjeCandy(item: any): boolean {

    if (
      !this.esUsuarioRegistrado ||
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) {

      return false;

    }

    if (
      this.getCantidadCanjeCandy(item) >=
      Number(item.cantidad)
    ) {

      return false;

    }

    return this.compraServicio.puedeCanjear(
      this.getPuntosCanjeCandy(item)
    );
  }

  aumentarCanjeCandy(item: any): void {

    if (
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) return;

    this.mensajeCanje = '';

    const nuevaCantidad =
      this.getCantidadCanjeCandy(item) + 1;

    const resultado =
      this.compraServicio.cambiarCantidadCanjeProducto(
        item.producto.id,
        nuevaCantidad
      );

    if (!resultado) {

      this.mensajeCanje =
        'No tenés puntos suficientes para canjear este producto.';

    }

    this.calcularTotales();
  }

  reducirCanjeCandy(item: any): void {

    if (
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) return;

    this.mensajeCanje = '';

    const nuevaCantidad = Math.max(
      0,
      this.getCantidadCanjeCandy(item) - 1
    );

    this.compraServicio.cambiarCantidadCanjeProducto(
      item.producto.id,
      nuevaCantidad
    );

    this.calcularTotales();
  }

  quitarTodosLosCanjes(): void {

    if (
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR
    ) return;

    this.compraServicio.asientosSeleccionados
      .forEach(asiento => {

        asiento.canjear = false;

      });

    this.compraServicio.productosCandy
      .forEach(item => {

        item.cantidadCanje = 0;

      });

    this.mensajeCanje = '';

    this.calcularTotales();
  }

  // ==========================================
  // CÁLCULO DE TOTALES
  // ==========================================

  calcularTotales(): void {

    this.resumen =
      this.compraServicio.getResumenCompra();

    // Entradas abonadas con dinero
    this.subtotalEntradas =
      (this.resumen?.asientos || []).reduce(
        (acc: number, asiento: any) => {

          if (asiento.canjear) {

            return acc;

          }

          return acc +
            this.getPrecioEntrada(asiento);

        }, 0
      );

    // Candy sin descuento semanal
    // Excluir unidades canjeadas
    this.subtotalCandyOriginal =
      (this.resumen?.candy || []).reduce(
        (acc: number, item: any) => {

          const producto = item?.producto || item;

          const precio =
            Number(producto.precio) || 0;

          const cantidadAbonada =
            this.getCantidadAbonadaCandy(item);

          return acc +
            (precio * cantidadAbonada);

        }, 0
      );

    // Candy con descuentos semanales
    this.subtotalCandy =
      (this.resumen?.candy || []).reduce(
        (acc: number, item: any) => {

          const precio =
            this.getPrecioCandy(item);

          const cantidadAbonada =
            this.getCantidadAbonadaCandy(item);

          return acc +
            (precio * cantidadAbonada);

        }, 0
      );

    this.subtotalCandyOriginal =
      this.redondear(this.subtotalCandyOriginal);

    this.subtotalCandy =
      this.redondear(this.subtotalCandy);

    this.descuentoCandy =
      this.redondear(
        this.subtotalCandyOriginal -
        this.subtotalCandy
      );

    this.subtotalCompraOriginal =
      this.redondear(
        this.subtotalEntradas +
        this.subtotalCandyOriginal
      );

    this.subtotalCompra =
      this.redondear(
        this.subtotalEntradas +
        this.subtotalCandy
      );

    // Descuento general del usuario
    if (this.porcentajeDescuento > 0) {

      this.mensajeDescuento =
        `Descuento aplicado (${this.porcentajeDescuento}%)`;

    } else {

      this.mensajeDescuento = '';

    }

    this.montoDescuento =
      this.redondear(
        this.subtotalCompra *
        this.porcentajeDescuento / 100
      );

    const totalConDescuento = Math.max(
      0,
      this.redondear(
        this.subtotalCompra -
        this.montoDescuento
      )
    );

    // Crédito disponible
    const creditoDisponible =
      Number(
        this.compraServicio.usuarioInfo.creditoDisponible
      ) || 0;

    this.creditoAplicado =
      this.redondear(
        Math.min(
          Math.max(0, creditoDisponible),
          totalConDescuento
        )
      );

    // Importe monetario final
    this.totalPagar = Math.max(
      0,
      this.redondear(
        totalConDescuento -
        this.creditoAplicado
      )
    );

    // RF22 - Actualizar puntos
    this.puntosDisponibles =
      this.compraServicio.usuarioInfo.puntosDisponibles ?? 0;

    this.puntosUsados =
      this.compraServicio.calcularPuntosUsados();

    this.puntosRestantes =
      this.compraServicio.obtenerPuntosRestantes();

    this.puntosGanados =
      this.compraServicio.calcularPuntosGanados(
        this.totalPagar
      );

    this.cdr.detectChanges();
  }

  private redondear(valor: number): number {

    return Math.round(
      (valor + Number.EPSILON) * 100
    ) / 100;

  }

  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  volverAlCandy(): void {

    if (
      this.cargando ||
      this.mostrarModalQR
    ) return;

    this.router.navigate(['/candy'], {
      queryParams: { modo: 'compra' }
    });
  }

  // ==========================================
  // CONFIRMAR COMPRA
  // ==========================================

  async procesarPago(): Promise<void> {

    if (
      this.cargando ||
      this.calculandoTotales ||
      this.mostrarModalQR ||
      !this.compraValida
    ) {

      return;

    }

    this.mensajeCanje = '';

    if (
      this.puntosUsados >
      this.puntosDisponibles
    ) {

      this.mensajeCanje =
        'No tenés puntos suficientes para confirmar la compra.';

      return;

    }

    this.cargando = true;
    this.cdr.detectChanges();

    try {

      const resultado =
        await this.compraServicio.confirmarYGuardarCompra(
          this.subtotalCompra,
          this.creditoAplicado,
          this.montoDescuento
        );

      if (resultado.exito) {

        this.codigoQRTexto =
          resultado.codigoQR || '';

        // Utilizar valores definitivos de Supabase
        this.totalPagar =
          resultado.total ?? this.totalPagar;

        this.puntosGanados =
          resultado.puntosGanados ?? this.puntosGanados;

        this.puntosUsados =
          resultado.puntosUsados ?? this.puntosUsados;

        this.puntosRestantes =
          resultado.puntosDisponibles ??
          (
            this.puntosDisponibles -
            this.puntosUsados +
            this.puntosGanados
          );

        // Bloquear una nueva confirmación
        this.mostrarModalQR = true;

        try {

          if (this.codigoQRTexto) {

            this.qrImageUrl =
              await QRCode.toDataURL(
                this.codigoQRTexto,
                {
                  width: 250,
                  margin: 2
                }
              );

          }

        } catch (error) {

          console.error(
            'Error al generar el QR de la compra:',
            error
          );

        }

      } else {

        console.error(
          'Error de compra:',
          resultado.error
        );

        alert(
          (
            resultado.error?.message ||
            'No se pudo confirmar la compra.'
          ) +
          '\nVerificá el estado de la compra antes de reintentar.'
        );

      }

    } catch (error) {

      console.error(
        'Error al procesar el pago:',
        error
      );

      alert(
        'Ocurrió un error al procesar la compra. ' +
        'Verificá su estado antes de volver a intentarlo.'
      );

    } finally {

      this.cargando = false;
      this.cdr.detectChanges();

    }
  }

  // ==========================================
  // COMPROBANTE PDF
  // ==========================================

  descargarPDF(): void {

    const doc = new jsPDF();

    doc.setFontSize(22);
    doc.setTextColor(40, 40, 40);
    doc.text('Cine Americano', 20, 20);

    doc.setFontSize(14);
    doc.setTextColor(100, 100, 100);

    doc.text(
      'Comprobante de Compra y Acceso',
      20,
      30
    );

    doc.setLineWidth(0.5);
    doc.line(20, 35, 190, 35);

    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);

    let yPos = 45;

    const agregarLinea = (
      texto: string,
      x: number = 20
    ) => {

      const lineas = doc.splitTextToSize(
        texto,
        190 - x
      );

      for (const linea of lineas) {

        if (yPos > 275) {

          doc.addPage();
          yPos = 20;

        }

        doc.text(linea, x, yPos);
        yPos += 8;

      }
    };

    const tituloPelicula =
      this.resumen?.pelicula?.titulo ||
      this.resumen?.pelicula?.nombre ||
      'Película';

    agregarLinea(`Película: ${tituloPelicula}`);

    agregarLinea(
      `Código de Acceso: ${this.codigoQRTexto}`
    );

    yPos += 5;

    agregarLinea('Asientos:');

    (this.resumen?.asientos || [])
      .forEach((asiento: any) => {

        const formaPago = asiento.canjear
          ? ' - Canje con puntos'
          : '';

        agregarLinea(
          `- Fila ${asiento.fila}, Butaca ${asiento.columna}${formaPago}`,
          25
        );

      });

    if (this.resumen?.candy?.length > 0) {

      yPos += 5;

      agregarLinea('Candy Bar:');

      this.resumen.candy.forEach((item: any) => {

        const nombre =
          this.getNombreCandy(item);

        const cantidad =
          Number(item.cantidad) || 1;

        const cantidadCanje =
          this.getCantidadCanjeCandy(item);

        agregarLinea(
          `- ${nombre} (x${cantidad})`,
          25
        );

        if (cantidadCanje > 0) {

          agregarLinea(
            `Unidades canjeadas: ${cantidadCanje}`,
            30
          );

        }

      });
    }

    yPos += 5;

    if (this.descuentoCandy > 0) {

      agregarLinea(
        `Descuento Candy: -$${this.descuentoCandy}`
      );

    }

    if (this.montoDescuento > 0) {

      agregarLinea(
        `Descuento aplicado (${this.porcentajeDescuento}%): -$${this.montoDescuento}`
      );

    }

    if (this.creditoAplicado > 0) {

      agregarLinea(
        `Crédito utilizado: $${this.creditoAplicado}`
      );

    }

    if (this.esUsuarioRegistrado) {

      agregarLinea(
        `Puntos utilizados: ${this.puntosUsados}`
      );

      agregarLinea(
        `Puntos ganados: ${this.puntosGanados}`
      );

      agregarLinea(
        `Saldo de puntos: ${this.puntosRestantes}`
      );

    }

    doc.setFontSize(14);

    agregarLinea(
      `Total final pagado: $${this.totalPagar}`
    );

    if (this.qrImageUrl) {

      yPos += 5;

      if (yPos + 50 > 280) {

        doc.addPage();
        yPos = 20;

      }

      doc.addImage(
        this.qrImageUrl,
        'PNG',
        80,
        yPos,
        50,
        50
      );

    }

    doc.save(
      `Entrada-Cine-${this.codigoQRTexto}.pdf`
    );
  }

  cerrarModalYFinalizar(): void {
    if (this.cargando) return;
    this.mostrarModalQR = false;
    this.compraServicio.limpiar();
    this.router.navigate(['/cartelera']);
  }
}