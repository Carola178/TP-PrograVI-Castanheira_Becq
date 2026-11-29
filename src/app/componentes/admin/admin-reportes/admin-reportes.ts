import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../../services/auth';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Workbook } from 'exceljs';

interface ReporteVenta {
    fecha: string;
    facturacion: number;
    entradas_vendidas: number;
    dinero_cobrado: number;
    credito_utilizado: number;
}

interface PeliculaMasVista {
    pelicula_id: number;
    pelicula: string;
    entradas_validadas: number;
}

interface ProductoMasVendido {
    producto_id: number;
    producto: string;
    unidades_vendidas: number;
}

@Component({
    selector: 'app-admin-reportes',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './admin-reportes.html',
    styleUrl: './admin-reportes.css'
})
export class AdminReportes implements OnInit {

    fechaDesde: string = '';
    fechaHasta: string = '';

    fechaDesdeReporte: string = '';
    fechaHastaReporte: string = '';

    reportes: ReporteVenta[] = [];
    peliculasMasVistas: PeliculaMasVista[] = [];
    productosMasVendidos: ProductoMasVendido[] = [];

    totalEntradasValidadas: number = 0;
    totalUnidadesVendidas: number = 0;

    maxEntradasValidadas: number = 0;
    maxUnidadesVendidas: number = 0;

    periodoSeleccionado: 'semana' | 'mes' | 'personalizado' = 'mes';

    totalFacturacion: number = 0;
    totalEntradas: number = 0;
    totalDineroCobrado: number = 0;
    totalCreditoUtilizado: number = 0;

    cargando: boolean = false;
    exportando: boolean = false;
    reporteGenerado: boolean = false;

    mensajeError: string = '';
    mensajeExportacion: string = '';

    private readonly encabezados = [
        'Fecha',
        'Entradas vendidas',
        'Facturación',
        'Dinero cobrado',
        'Crédito utilizado'
    ];

    private readonly notaReporte =
        'La facturación incluye las compras confirmadas de entradas ' +
        'y Candy Bar con detalles válidos, incluyendo los importes ' +
        'abonados con crédito. No se contabilizan las compras canceladas.';

    constructor(
        private auth: Auth,
        private cdr: ChangeDetectorRef
    ) {}

    ngOnInit(): void {
        this.inicializarFechas();
        this.generarReporte();
    }


// =========================================
// FILTROS TEMPORALES
// =========================================

obtenerFechaActual(): string {

    return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}

    inicializarFechas(): void {
        const hoy = this.obtenerFechaActual();
        this.periodoSeleccionado = 'mes';
        this.fechaDesde = hoy.substring(0, 7) + '-01';
        this.fechaHasta = hoy;
    }

    seleccionarPeriodo(
        periodo: 'semana' | 'mes' | 'personalizado'
    ): void {
        if (this.cargando || this.exportando) {
            return;
        }
        this.periodoSeleccionado = periodo;
        const hoy = this.obtenerFechaActual();
        if (periodo === 'personalizado') {
            return;
        }
        if (periodo === 'mes') {
            this.inicializarFechas();
        } else if (periodo === 'semana') {

            const fecha = new Date(`${hoy}T00:00:00Z`);
            const diaSemana = fecha.getUTCDay();
            const diferencia =
                diaSemana === 0 ? 6 : diaSemana - 1;

            fecha.setUTCDate(
                fecha.getUTCDate() - diferencia
            );
            this.fechaDesde =
                fecha.toISOString().substring(0, 10);
            this.fechaHasta = hoy;
        }
        this.generarReporte();
    }

async generarReporte(): Promise<void> {
    if (this.cargando || this.exportando) {
        return;
    }

    this.mensajeError = '';
    this.mensajeExportacion = '';
    this.reporteGenerado = false;

    this.reportes = [];
    this.peliculasMasVistas = [];
    this.productosMasVendidos = [];

    this.limpiarTotales();

    this.totalEntradasValidadas = 0;
    this.totalUnidadesVendidas = 0;
    this.maxEntradasValidadas = 0;
    this.maxUnidadesVendidas = 0;

    if (!this.fechaDesde || !this.fechaHasta) {

        this.mensajeError =
            'Debés seleccionar ambas fechas.';

        return;
    }

    if (this.fechaDesde > this.fechaHasta) {

        this.mensajeError =
            'La fecha desde no puede ser mayor a la fecha hasta.';

        return;
    }

    this.cargando = true;

    const desde = this.fechaDesde;
    const hasta = this.fechaHasta;

    const parametros = {
        p_fecha_desde: desde,
        p_fecha_hasta: hasta
    };

    try {

        // Consultar los tres reportes simultáneamente

        const [
            resultadoVentas,
            resultadoPeliculas,
            resultadoProductos
        ] = await Promise.all([

            this.auth.supabase.rpc(
                'obtener_reporte_ventas',
                parametros
            ),

            this.auth.supabase.rpc(
                'obtener_peliculas_mas_vistas',
                parametros
            ),

            this.auth.supabase.rpc(
                'obtener_productos_mas_vendidos',
                parametros
            )

        ]);

        if (resultadoVentas.error) {
            throw resultadoVentas.error;
        }

        if (resultadoPeliculas.error) {
            throw resultadoPeliculas.error;
        }

        if (resultadoProductos.error) {
            throw resultadoProductos.error;
        }

        // REPORTE DE FACTURACIÓN

        this.reportes = (resultadoVentas.data ?? []).map(
            (reporte: ReporteVenta) => ({
                fecha: reporte.fecha,
                facturacion: Number(reporte.facturacion),
                entradas_vendidas: Number(
                    reporte.entradas_vendidas
                ),
                dinero_cobrado: Number(
                    reporte.dinero_cobrado
                ),
                credito_utilizado: Number(
                    reporte.credito_utilizado
                )
            })
        );

        // PELÍCULAS MÁS VISTAS

        this.peliculasMasVistas =
            (resultadoPeliculas.data ?? []).map(
                (pelicula: PeliculaMasVista) => ({
                    pelicula_id: pelicula.pelicula_id,
                    pelicula: pelicula.pelicula,
                    entradas_validadas: Number(
                        pelicula.entradas_validadas
                    )
                })
            ).sort(
                (a: PeliculaMasVista, b: PeliculaMasVista) =>
                    b.entradas_validadas - a.entradas_validadas
            );

        // PRODUCTOS MÁS VENDIDOS

        this.productosMasVendidos =
            (resultadoProductos.data ?? []).map(
                (producto: ProductoMasVendido) => ({
                    producto_id: producto.producto_id,
                    producto: producto.producto,
                    unidades_vendidas: Number(
                        producto.unidades_vendidas
                    )
                })
            ).sort(
                (a: ProductoMasVendido, b: ProductoMasVendido) =>
                    b.unidades_vendidas - a.unidades_vendidas
            );

        this.calcularTotales();
        this.calcularEstadisticas();
        this.fechaDesdeReporte = desde;
        this.fechaHastaReporte = hasta;
        this.reporteGenerado = true;
    } catch (error) {
        console.error(
            'Error al generar los reportes:',
            error
        );
        this.mensajeError =
            'No se pudieron generar los reportes administrativos.';
    } finally {
        this.cargando = false;
        this.cdr.detectChanges();
    }
}


    calcularEstadisticas(): void {
        this.totalEntradasValidadas =
            this.peliculasMasVistas.reduce(
                (total, pelicula) =>
                    total + pelicula.entradas_validadas,
                0
            );
        this.totalUnidadesVendidas =
            this.productosMasVendidos.reduce(
                (total, producto) =>
                    total + producto.unidades_vendidas,
                0
            );
        this.maxEntradasValidadas = Math.max(
            0,
            ...this.peliculasMasVistas.map(
                pelicula => pelicula.entradas_validadas
            )
        );

        this.maxUnidadesVendidas = Math.max(
            0,
            ...this.productosMasVendidos.map(
                producto => producto.unidades_vendidas
            )
        );
    }


    calcularAnchoBarra(
        cantidad: number,
        maximo: number
    ): number {
        if (maximo === 0) {
            return 0;
        }
        return (cantidad / maximo) * 100;
    }


    calcularPorcentaje(
        cantidad: number,
        total: number
    ): string {
        if (total === 0) {
            return '0';
        }
        return new Intl.NumberFormat('es-AR', {
            maximumFractionDigits: 1
        }).format((cantidad / total) * 100);
    }


    get peliculaDestacada(): PeliculaMasVista | null {
        return this.peliculasMasVistas[0] ?? null;
    }

    get productoDestacado(): ProductoMasVendido | null {
        return this.productosMasVendidos[0] ?? null;
    }

    get empatePeliculas(): boolean {
        return this.peliculasMasVistas.length > 1 &&
            this.peliculasMasVistas[0].entradas_validadas ===
            this.peliculasMasVistas[1].entradas_validadas;
    }

    get empateProductos(): boolean {
        return this.productosMasVendidos.length > 1 &&
            this.productosMasVendidos[0].unidades_vendidas ===
            this.productosMasVendidos[1].unidades_vendidas;
    }

    calcularTotales(): void {
        this.limpiarTotales();
        for (const reporte of this.reportes) {
            this.totalFacturacion += reporte.facturacion;
            this.totalEntradas += reporte.entradas_vendidas;
            this.totalDineroCobrado += reporte.dinero_cobrado;
            this.totalCreditoUtilizado += reporte.credito_utilizado;
        }
    }


    limpiarTotales(): void {
        this.totalFacturacion = 0;
        this.totalEntradas = 0;
        this.totalDineroCobrado = 0;
        this.totalCreditoUtilizado = 0;
    }


    limpiarFiltros(): void {
        if (this.cargando || this.exportando) {
            return;
        }
        this.inicializarFechas();
        this.generarReporte();
    }

    get filtrosModificados(): boolean {
        return this.reporteGenerado && (
            this.fechaDesde !== this.fechaDesdeReporte ||
            this.fechaHasta !== this.fechaHastaReporte
        );
    }

    get puedeExportar(): boolean {
        return this.reporteGenerado &&
            !this.cargando &&
            !this.exportando &&
            !this.mensajeError &&
            !this.filtrosModificados;
    }


    private obtenerNombreArchivo(extension: string): string {
        return `Reporte_Facturacion_${this.fechaDesdeReporte}_${this.fechaHastaReporte}.${extension}`;
    }


    private obtenerPeriodo(): string {
        return `${this.formatearFecha(this.fechaDesdeReporte)} al ${this.formatearFecha(this.fechaHastaReporte)}`;
    }


    private obtenerFechaGeneracion(): string {
        return new Intl.DateTimeFormat('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            dateStyle: 'short',
            timeStyle: 'medium'
        }).format(new Date());
    }

    // =========================================
    // EXPORTAR REPORTE A PDF
    // =========================================

    exportarPDF(): void {
        if (!this.puedeExportar) {
            return;
        }
        this.exportando = true;
        this.mensajeExportacion = '';

        try {
            const doc = new jsPDF({
                orientation: 'landscape',
                unit: 'mm',
                format: 'a4'
            });

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(22);
            doc.setTextColor(98, 42, 42);
            doc.text('Cine Americano', 14, 18);
            doc.setFontSize(16);
            doc.text('Reporte de facturación', 14, 28);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            doc.setTextColor(60, 60, 60);
            doc.text(
                `Período: ${this.obtenerPeriodo()}`,
                14,
                38
            );
            doc.text(
                `Generado: ${this.obtenerFechaGeneracion()}`,
                14,
                45
            );

            const filas = this.reportes.map(reporte => [
                this.formatearFecha(reporte.fecha),
                reporte.entradas_vendidas.toString(),
                this.formatearMoneda(reporte.facturacion),
                this.formatearMoneda(reporte.dinero_cobrado),
                this.formatearMoneda(reporte.credito_utilizado)
            ]);
            if (filas.length === 0) {
                filas.push([
                    'Sin ventas',
                    '0',
                    this.formatearMoneda(0),
                    this.formatearMoneda(0),
                    this.formatearMoneda(0)
                ]);
            }

            autoTable(doc, {
                startY: 54,
                head: [this.encabezados],
                body: filas,

                foot: [[
                    'Total acumulado',
                    this.totalEntradas.toString(),
                    this.formatearMoneda(this.totalFacturacion),
                    this.formatearMoneda(this.totalDineroCobrado),
                    this.formatearMoneda(this.totalCreditoUtilizado)
                ]],
                theme: 'grid',
                showFoot: 'lastPage',
                margin: {
                    top: 18,
                    bottom: 25
                },

                styles: {
                    font: 'helvetica',
                    fontSize: 10,
                    cellPadding: 4
                },

                headStyles: {
                    fillColor: [98, 42, 42],
                    textColor: [255, 255, 255],
                    fontStyle: 'bold'
                },

                alternateRowStyles: {
                    fillColor: [247, 238, 238]
                },

                footStyles: {
                    fillColor: [98, 42, 42],
                    textColor: [255, 255, 255],
                    fontStyle: 'bold'
                },

                columnStyles: {
                    1: { halign: 'right' },
                    2: { halign: 'right' },
                    3: { halign: 'right' },
                    4: { halign: 'right' }
                }

            });

            const documentoConTabla = doc as jsPDF & {
                lastAutoTable?: { finalY: number }
            };

            let posicionY =
                (documentoConTabla.lastAutoTable?.finalY ?? 54) + 12;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(90, 90, 90);

            const nota = doc.splitTextToSize(
                this.notaReporte,
                260
            );

            const alturaNota = nota.length * 4;

            if (
                posicionY + alturaNota >
                doc.internal.pageSize.getHeight() - 20
            ) {
                doc.addPage();
                posicionY = 20;
            }

            doc.text(nota, 14, posicionY);

            const cantidadPaginas = doc.getNumberOfPages();

            for (let pagina = 1; pagina <= cantidadPaginas; pagina++) {
                doc.setPage(pagina);
                doc.setFontSize(9);
                doc.setTextColor(90, 90, 90);

                doc.text(
                    `Página ${pagina} de ${cantidadPaginas}`,
                    doc.internal.pageSize.getWidth() - 14,
                    doc.internal.pageSize.getHeight() - 10,
                    { align: 'right' }
                );
            }

            doc.save(this.obtenerNombreArchivo('pdf'));
        } catch (error) {
            console.error('Error al exportar PDF:', error);
            this.mensajeExportacion =
                'No se pudo exportar el reporte a PDF.';
        } finally {

            this.exportando = false;
            this.cdr.detectChanges();
        }
    }

    // =========================================
    // EXPORTAR REPORTE A EXCEL
    // =========================================

    async exportarExcel(): Promise<void> {

        if (!this.puedeExportar) {
            return;
        }

        this.exportando = true;
        this.mensajeExportacion = '';

        try {

            const libro = new Workbook();

            libro.creator = 'Cine Americano';
            libro.created = new Date();

            const hoja = libro.addWorksheet('Facturación');

            // Ancho de las columnas

            hoja.columns = [
                { width: 23 },
                { width: 22 },
                { width: 23 },
                { width: 23 },
                { width: 23 }
            ];

            // Encabezado principal

            hoja.mergeCells('A1:E1');

            const titulo = hoja.getCell('A1');

            titulo.value = 'CINE AMERICANO - REPORTE DE FACTURACIÓN';

            titulo.font = {
                bold: true,
                size: 16,
                color: { argb: 'FFFFFFFF' }
            };

            titulo.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF622A2A' }
            };

            titulo.alignment = {
                vertical: 'middle',
                horizontal: 'center'
            };

            hoja.getRow(1).height = 32;

            // Período del reporte

            hoja.mergeCells('A2:E2');

            hoja.getCell('A2').value =
                `Período: ${this.obtenerPeriodo()}`;

            hoja.mergeCells('A3:E3');

            hoja.getCell('A3').value =
                `Generado: ${this.obtenerFechaGeneracion()}`;

            hoja.addRow([]);

            // Encabezados de la tabla

            const encabezado = hoja.addRow(this.encabezados);

            encabezado.height = 25;

            encabezado.eachCell(celda => {

                celda.font = {
                    bold: true,
                    color: { argb: 'FFFFFFFF' }
                };

                celda.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'FF622A2A' }
                };

                celda.alignment = {
                    vertical: 'middle',
                    horizontal: 'center'
                };

            });

            // Detalle de facturación diaria

            for (const reporte of this.reportes) {

                const fila = hoja.addRow([
                    new Date(`${reporte.fecha}T00:00:00Z`),
                    reporte.entradas_vendidas,
                    reporte.facturacion,
                    reporte.dinero_cobrado,
                    reporte.credito_utilizado
                ]);

                fila.height = 22;

                fila.getCell(1).numFmt = 'dd/mm/yyyy';

                if (fila.number % 2 === 0) {

                    fila.eachCell(celda => {

                        celda.fill = {
                            type: 'pattern',
                            pattern: 'solid',
                            fgColor: { argb: 'FFF7EEEE' }
                        };

                    });

                }

            }

            if (this.reportes.length === 0) {

                hoja.addRow([
                    'Sin ventas',
                    0,
                    0,
                    0,
                    0
                ]);

            }

            // Totales acumulados

            const filaTotal = hoja.addRow([
                'TOTAL ACUMULADO',
                this.totalEntradas,
                this.totalFacturacion,
                this.totalDineroCobrado,
                this.totalCreditoUtilizado
            ]);

            filaTotal.height = 25;

            filaTotal.eachCell(celda => {

                celda.font = {
                    bold: true,
                    color: { argb: 'FFFFFFFF' }
                };

                celda.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'FF622A2A' }
                };

            });

            // Formato numérico y monetario

            for (
                let numeroFila = 6;
                numeroFila <= filaTotal.number;
                numeroFila++
            ) {

                const fila = hoja.getRow(numeroFila);

                fila.getCell(2).numFmt = '0';

                for (let columna = 3; columna <= 5; columna++) {

                    fila.getCell(columna).numFmt =
                        '"$" #,##0.00';

                }

            }

            // Filtros en encabezados

            if (this.reportes.length > 0) {

                hoja.autoFilter = {
                    from: 'A5',
                    to: `E${filaTotal.number - 1}`
                };

            }

            // Mantener encabezados visibles

            hoja.views = [{
                state: 'frozen',
                ySplit: 5
            }];

            // Nota informativa

            const numeroFilaNota = filaTotal.number + 2;

            hoja.mergeCells(
                `A${numeroFilaNota}:E${numeroFilaNota}`
            );

            const nota = hoja.getCell(`A${numeroFilaNota}`);

            nota.value = this.notaReporte;

            nota.font = {
                italic: true,
                color: { argb: 'FF666666' }
            };

            nota.alignment = {
                wrapText: true,
                vertical: 'middle'
            };

            hoja.getRow(numeroFilaNota).height = 45;

            // Generar archivo XLSX

            const buffer = await libro.xlsx.writeBuffer();

            const archivo = new Blob(
                [new Uint8Array(buffer)],
                {
                    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                }
            );

            const url = URL.createObjectURL(archivo);

            const enlace = document.createElement('a');

            enlace.href = url;
            enlace.download = this.obtenerNombreArchivo('xlsx');

            document.body.appendChild(enlace);

            enlace.click();
            enlace.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

        } catch (error) {

            console.error('Error al exportar Excel:', error);

            this.mensajeExportacion =
                'No se pudo exportar el reporte a Excel.';

        } finally {

            this.exportando = false;
            this.cdr.detectChanges();

        }
    }

    formatearMoneda(valor: number): string {
        return new Intl.NumberFormat('es-AR', {
            style: 'currency',
            currency: 'ARS',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(valor);
    }

    formatearFecha(fecha: string): string {
        const [anio, mes, dia] = fecha.split('-');
        return `${dia}/${mes}/${anio}`;
    }
}