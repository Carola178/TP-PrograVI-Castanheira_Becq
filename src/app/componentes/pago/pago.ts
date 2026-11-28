import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { CompraServicio } from '../../services/compraServicio';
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

  readonly precioEntradaBase = 25000;
  readonly precioEntradaVip = 65000;
  readonly precioEntradaDiscapacidad = 20000;

  mostrarModalQR = false;
  codigoQRTexto = '';
  qrImageUrl = '';

  get compraValida(): boolean {
    const funcionId = Number(this.compraServicio.funcionId);
    return Number.isInteger(funcionId) &&
            funcionId > 0 &&
            this.compraServicio.asientosSeleccionados.length > 0 &&
            !!this.compraServicio.peliculaSeleccionada;
  }

  constructor(
    public compraServicio: CompraServicio,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit(): Promise<void> {
      if (!this.compraValida) {
          this.router.navigate(['/cartelera']);
          return;
      }

      try {
          await this.compraServicio.cargarUsuarioCompra();
          this.resumen = this.compraServicio.getResumenCompra();

          if (!this.resumen.pelicula &&
              this.compraServicio.peliculaSeleccionada) {

              this.resumen.pelicula =
                  this.compraServicio.peliculaSeleccionada;
          }
          await this.calcularTotales();

      } catch (error) {
          console.error('Error al preparar la compra:', error);

          alert('No se pudo preparar la compra.');

          this.router.navigate(['/candy'], {
              queryParams: { modo: 'compra' }
          });

      } finally {
          this.calculandoTotales = false;
          this.cdr.detectChanges();
      }
  }

  esVip(asiento: any): boolean {
    const fila = asiento?.fila?.toUpperCase();
    return asiento?.esVip || ['R', 'S', 'T'].includes(fila);
  }

  getNombreCandy(item: any): string {
    return item?.producto?.nombre || item?.nombre || 'Producto Candy';
  }

  getPrecioCandy(item: any): number {
      const producto = item?.producto || item;
      return this.compraServicio
          .obtenerPrecioFinalProducto(producto);
  }

async calcularTotales() {

    // Calcular subtotal de entradas
    this.subtotalEntradas = (this.resumen?.asientos || []).reduce(
        (acc: number, b: any) => {

            let precioAlternativo = this.precioEntradaBase;

            if (b.esDiscapacidad || b.tipo === 'DISCAPACIDAD') {
                precioAlternativo = this.precioEntradaDiscapacidad;
            } else if (this.esVip(b) || b.tipo === 'VIP') {
                precioAlternativo = this.precioEntradaVip;
            }

            const precio = b.precio != null
                ? Number(b.precio)
                : precioAlternativo;

            return acc + precio;

        }, 0
    );

    // Subtotal Candy sin descuentos
    this.subtotalCandyOriginal = (this.resumen?.candy || []).reduce(
        (acc: number, item: any) => {

            const producto = item?.producto || item;
            const precio = Number(producto.precio) || 0;
            const cantidad = Number(item.cantidad) || 1;

            return acc + (precio * cantidad);

        }, 0
    );

    // Subtotal Candy con descuentos semanales
    this.subtotalCandy = (this.resumen?.candy || []).reduce(
        (acc: number, item: any) => {

            const precio = this.getPrecioCandy(item);
            const cantidad = Number(item.cantidad) || 1;

            return acc + (precio * cantidad);

        }, 0
    );

    // Calcular descuento de Candy
    this.descuentoCandy =
        this.subtotalCandyOriginal - this.subtotalCandy;

    // Subtotal original de la compra
    this.subtotalCompraOriginal =
        this.subtotalEntradas + this.subtotalCandyOriginal;

    // Subtotal con descuentos de Candy
    this.subtotalCompra =
        this.subtotalEntradas + this.subtotalCandy;

    // Obtener descuento general del usuario
    try {

        const rawDescuento =
            await this.compraServicio.calcularPorcentajeDescuento();

        this.porcentajeDescuento = Number(rawDescuento) || 0;

    } catch {

        this.porcentajeDescuento = 0;

    }

    // Validar porcentaje de descuento
    if (
        !Number.isFinite(this.porcentajeDescuento) ||
        this.porcentajeDescuento < 0 ||
        this.porcentajeDescuento > 100
    ) {
        this.porcentajeDescuento = 0;
    }

    // Mostrar mensaje del descuento aplicado
    if (this.porcentajeDescuento > 0) {

        this.mensajeDescuento =
            `Descuento aplicado (${this.porcentajeDescuento}%)`;

    } else {

        this.mensajeDescuento = '';

    }

    // Calcular descuento general con dos decimales
    this.montoDescuento = Math.round(
        (this.subtotalCompra * this.porcentajeDescuento / 100) * 100
    ) / 100;

    // Calcular total después del descuento
    const totalConDescuento = Math.max(
        0,
        Math.round(
            (this.subtotalCompra - this.montoDescuento) * 100
        ) / 100
    );

    // Obtener crédito disponible del usuario
    const creditoDisponible =
        Number(this.compraServicio.usuarioInfo.creditoDisponible) || 0;

    // Aplicar crédito disponible
    if (creditoDisponible > 0) {

        this.creditoAplicado = Math.round(
            Math.min(creditoDisponible, totalConDescuento) * 100
        ) / 100;

    } else {

        this.creditoAplicado = 0;

    }

    // Calcular importe final a pagar
    this.totalPagar = Math.max(
        0,
        Math.round(
            (totalConDescuento - this.creditoAplicado) * 100
        ) / 100
    );

    this.cdr.detectChanges();
}

volverAlCandy(): void {

    if (this.cargando || this.mostrarModalQR) return;

    this.router.navigate(['/candy'], {
        queryParams: { modo: 'compra' }
    });
}

async procesarPago() {

    // Evitar pagos duplicados desde la pantalla
    if (
        this.cargando ||
        this.calculandoTotales ||
        this.mostrarModalQR ||
        !this.compraValida
    ) {
        return;
    }

    this.cargando = true;
    this.cdr.detectChanges();

    try {

        // Confirmar compra mediante la RPC de Supabase
        const resultado =
            await this.compraServicio.confirmarYGuardarCompra(
                this.subtotalCompra,
                this.creditoAplicado,
                this.montoDescuento
            );

        if (resultado.exito) {

            this.codigoQRTexto = resultado.codigoQR || '';

            // Generar imagen del código QR
            try {

                if (this.codigoQRTexto) {

                    this.qrImageUrl = await QRCode.toDataURL(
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

            // Mostrar modal de compra exitosa
            this.mostrarModalQR = true;

        } else {

            console.error(
                'Error de compra:',
                resultado.error
            );

            alert(
                (resultado.error?.message ||
                    'No se pudo confirmar la compra.') +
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

// --------------------Entradas PDF---------------
  descargarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.setTextColor(40, 40, 40);
    doc.text("Cine Americano", 20, 20);

    doc.setFontSize(14);
    doc.setTextColor(100, 100, 100);
    doc.text("Comprobante de Compra y Acceso", 20, 30);

    doc.setLineWidth(0.5);
    doc.line(20, 35, 190, 35);

    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    const tituloPelicula = this.resumen?.pelicula?.titulo || this.resumen?.pelicula?.nombre || 'Película';
    doc.text(`Película: ${tituloPelicula}`, 20, 45);
    doc.text(`Código de Acceso: ${this.codigoQRTexto}`, 20, 53);


    doc.text("Asientos:", 20, 65);
    let yPos = 73;
    (this.resumen?.asientos || []).forEach((asiento: any) => {
      doc.text(`- Fila ${asiento.fila}, Butaca ${asiento.columna || asiento.numero}`, 25, yPos);
      yPos += 8;
    });

    if (this.resumen?.candy && this.resumen.candy.length > 0) {
      yPos += 5;
      doc.text("Candy Bar:", 20, yPos);
      yPos += 8;
      this.resumen.candy.forEach((item: any) => {
        const nombre = item?.producto?.nombre || item?.nombre || 'Producto';
        const cantidad = item?.cantidad || 1;
        doc.text(`- ${nombre} (x${cantidad})`, 25, yPos);
        yPos += 8;
      });
    }

    yPos += 10;
    doc.setFontSize(14);
    if (this.montoDescuento > 0) {
      doc.text(`Descuento Aplicado (${this.porcentajeDescuento}%): -$${this.montoDescuento}`, 20, yPos);
      yPos += 8;
    }
    doc.text(`Total Final Pagado: $${this.totalPagar}`, 20, yPos);

    if (this.qrImageUrl) {
      doc.addImage(this.qrImageUrl, 'PNG', 130, 45, 50, 50);
    }
    doc.save(`Entrada-Cine-${this.codigoQRTexto}.pdf`);
  }

  cerrarModalYFinalizar() {
    this.mostrarModalQR = false;
    this.compraServicio.limpiar();
    this.router.navigate(['/cartelera']);
  }
}