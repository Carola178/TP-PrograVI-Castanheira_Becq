import { Injectable } from '@angular/core';
import { Auth } from './auth';
import { PeliculaData } from '../models/peliculaData';
import { Butaca } from '../models/butacaData';
import { Producto } from '../models/productoData';

export interface UsuarioCompra {
    id?: number;
    authId?: string;
    esRegistrado: boolean;
    creditoDisponible: number;
    fechaNacimiento?: string;
    puntosDisponibles?: number;
}

export interface ConfiguracionDescuento {
    clave: string;
    valor: number;
    descripcion?: string;
}

export interface ItemCandySeleccionado {
    producto: Producto;
    cantidad: number;
    cantidadCanje?: number;
}

@Injectable({
    providedIn: 'root'
})
export class CompraServicio {

    public funcionId: number | string | null = null;
    public fechaSeleccionada: string = '';
    public horarioSeleccionado: string = '';
    public idiomaSeleccionado: string = 'Castellano';
    public dimensionSeleccionada: string = '2D';

    public asientosSeleccionados: Butaca[] = [];
    public productosCandy: ItemCandySeleccionado[] = [];

    public usuarioInfo: UsuarioCompra = {
        esRegistrado: false,
        creditoDisponible: 0,
        puntosDisponibles: 0
    };

    public peliculaSeleccionada: PeliculaData | null = null;

    constructor(private auth: Auth) {}

    private get supabase() {
        return this.auth.supabase;
    }

    seleccionarFuncion(
        pelicula: PeliculaData | any,
        funcionId?: number | string
    ): void {

        if (pelicula) {
            this.peliculaSeleccionada = pelicula;
        }

        if (funcionId !== undefined) {
            this.funcionId = funcionId;
        }
    }

    seleccionarAsientos(
        asientos: Butaca[],
        funcionId?: number | string
    ): void {

        this.asientosSeleccionados = asientos.map(asiento => ({
            ...asiento,
            canjear: asiento.canjear ?? false
        }));

        if (funcionId !== undefined) {
            this.funcionId = funcionId;
        }
    }

    // ==========================================
    // USUARIO Y PUNTOS DISPONIBLES
    // ==========================================

    async cargarUsuarioCompra(): Promise<void> {

        const { data: sesion, error: errorSesion } =
            await this.supabase.auth.getSession();

        if (errorSesion) {
            throw errorSesion;
        }

        if (!sesion.session) {

            this.usuarioInfo = {
                esRegistrado: false,
                creditoDisponible: 0,
                puntosDisponibles: 0
            };

            return;
        }

        const { data: autenticacion, error: errorAuth } =
            await this.supabase.auth.getUser();

        if (errorAuth || !autenticacion.user) {
            throw new Error(
                'No se pudo identificar al usuario autenticado.'
            );
        }

        const { data: usuario, error } =
            await this.supabase
                .from('Usuarios')
                .select(
                    'id, auth_id, fechaNacimiento, creditoDisponible'
                )
                .eq('auth_id', autenticacion.user.id)
                .single();

        if (error || !usuario) {
            throw new Error(
                'No se encontró el usuario en la base de datos.'
            );
        }

        const puntosDisponibles =
            await this.obtenerPuntosDisponibles(usuario.id);

        this.usuarioInfo = {
            id: usuario.id,
            authId: usuario.auth_id,
            esRegistrado: true,
            creditoDisponible:
                Number(usuario.creditoDisponible) || 0,
            fechaNacimiento: usuario.fechaNacimiento,
            puntosDisponibles
        };

        console.log(
            'Usuario de la compra:',
            this.usuarioInfo
        );
    }

    async obtenerPuntosDisponibles(
        usuarioId: number
    ): Promise<number> {

        const { data, error } = await this.supabase
            .from('compras')
            .select('puntosGanados, puntosUsados')
            .eq('usuarioId', usuarioId)
            .eq('estado', 'CONFIRMADA');

        if (error) {
            throw error;
        }

        const saldo = (data ?? []).reduce(
            (total, compra) => {

                const ganados =
                    Number(compra.puntosGanados) || 0;

                const usados =
                    Number(compra.puntosUsados) || 0;

                return total + ganados - usados;

            }, 0
        );

        return Math.max(0, saldo);
    }

    // ==========================================
    // PRODUCTOS CANDY
    // ==========================================

    agregarProductoCandy(producto: Producto): void {

        const index = this.productosCandy.findIndex(
            item => item.producto.id === producto.id
        );

        if (index >= 0) {

            this.productosCandy[index].cantidad++;

        } else {

            this.productosCandy.push({
                producto,
                cantidad: 1,
                cantidadCanje: 0
            });
        }
    }

    reducirProductoCandy(
        productoId: number | string
    ): void {

        const index = this.productosCandy.findIndex(
            item => Number(item.producto.id) ===
                Number(productoId)
        );

        if (index >= 0) {

            const item = this.productosCandy[index];

            item.cantidad--;

            item.cantidadCanje = Math.min(
                item.cantidadCanje ?? 0,
                Math.max(0, item.cantidad)
            );

            if (item.cantidad <= 0) {
                this.productosCandy.splice(index, 1);
            }
        }
    }

    getCantidadProducto(
        productoId: number | string
    ): number {

        const item = this.productosCandy.find(
            i => Number(i.producto.id) ===
                Number(productoId)
        );

        return item ? item.cantidad : 0;
    }

    obtenerPorcentajeDescuentoProducto(
        producto: Producto
    ): number {

        const descuento = String(
            producto?.descuento_semanal ?? ''
        );

        const coincidencia =
            descuento.match(/(\d+(?:[.,]\d+)?)\s*%/);

        if (!coincidencia) {
            return 0;
        }

        const porcentaje = Number(
            coincidencia[1].replace(',', '.')
        );

        if (porcentaje < 0 || porcentaje > 100) {
            return 0;
        }

        return porcentaje;
    }

    obtenerPrecioFinalProducto(
        producto: Producto
    ): number {

        const precio = Number(producto?.precio) || 0;

        const porcentaje =
            this.obtenerPorcentajeDescuentoProducto(producto);

        const descuento = (precio * porcentaje) / 100;

        return Math.round(
            (precio - descuento) * 100
        ) / 100;
    }

    // ==========================================
    // RF22 - CANJE DE PUNTOS
    // ==========================================

    obtenerPuntosCanjeEntrada(): number {

        return Math.max(
            0,
            Number(
                this.peliculaSeleccionada?.puntos_canje
            ) || 0
        );
    }

    obtenerPuntosCanjeProducto(
        producto: Producto
    ): number {

        return Math.max(
            0,
            Number(producto.puntos_canje) || 0
        );
    }

    calcularPuntosUsados(): number {

        const puntosEntradas =
            this.asientosSeleccionados.reduce(
                (total, asiento) => {

                    if (!asiento.canjear) {
                        return total;
                    }

                    return total +
                        this.obtenerPuntosCanjeEntrada();

                }, 0
            );

        const puntosCandy =
            this.productosCandy.reduce(
                (total, item) => {

                    const cantidadCanje =
                        item.cantidadCanje ?? 0;

                    const puntos =
                        this.obtenerPuntosCanjeProducto(
                            item.producto
                        );

                    return total +
                        (puntos * cantidadCanje);

                }, 0
            );

        return puntosEntradas + puntosCandy;
    }

    obtenerPuntosRestantes(): number {

        return Math.max(
            0,
            (this.usuarioInfo.puntosDisponibles ?? 0) -
            this.calcularPuntosUsados()
        );
    }

    puedeCanjear(puntosNecesarios: number): boolean {

        return (
            this.usuarioInfo.esRegistrado &&
            Number.isInteger(puntosNecesarios) &&
            puntosNecesarios > 0 &&
            this.obtenerPuntosRestantes() >= puntosNecesarios
        );
    }

    cambiarCanjeAsiento(
        asiento: Butaca,
        canjear: boolean
    ): boolean {

        const seleccionado =
            this.asientosSeleccionados.find(
                item =>
                    item.fila === asiento.fila &&
                    item.columna === asiento.columna
            );

        if (!seleccionado) {
            return false;
        }

        if (Boolean(seleccionado.canjear) === canjear) {
            return true;
        }

        if (canjear) {

            const puntos =
                this.obtenerPuntosCanjeEntrada();

            if (!this.puedeCanjear(puntos)) {
                return false;
            }
        }

        seleccionado.canjear = canjear;

        return true;
    }

    cambiarCantidadCanjeProducto(
        productoId: number | string,
        cantidadCanje: number
    ): boolean {

        const item = this.productosCandy.find(
            i => Number(i.producto.id) ===
                Number(productoId)
        );

        if (!item) {
            return false;
        }

        if (
            !Number.isInteger(cantidadCanje) ||
            cantidadCanje < 0 ||
            cantidadCanje > item.cantidad
        ) {
            return false;
        }

        const cantidadAnterior =
            item.cantidadCanje ?? 0;

        const diferencia =
            cantidadCanje - cantidadAnterior;

        if (diferencia > 0) {

            const puntosNecesarios =
                diferencia *
                this.obtenerPuntosCanjeProducto(
                    item.producto
                );

            if (!this.puedeCanjear(puntosNecesarios)) {
                return false;
            }
        }

        item.cantidadCanje = cantidadCanje;

        return true;
    }

    // ==========================================
    // RESUMEN DE COMPRA
    // ==========================================

    getResumenCompra() {

        const totalEntradas =
            this.asientosSeleccionados.reduce(
                (acc, b) => {

                    if (b.canjear) {
                        return acc;
                    }

                    const fila = b.fila.toUpperCase();

                    const esVip =
                        b.esVip ||
                        ['R', 'S', 'T'].includes(fila);

                    const esDiscapacidad =
                        b.esDiscapacidad ||
                        b.tipo === 'DISCAPACIDAD';

                    let precioBase = 25000;

                    if (esDiscapacidad) {
                        precioBase = 20000;
                    } else if (esVip) {
                        precioBase = 65000;
                    }

                    return acc +
                        (Number(b.precio) || precioBase);

                }, 0
            );

        const totalCandy =
            this.productosCandy.reduce(
                (acc, item) => {

                    const precio =
                        this.obtenerPrecioFinalProducto(
                            item.producto
                        );

                    const cantidad =
                        Number(item.cantidad) || 1;

                    const cantidadCanje =
                        item.cantidadCanje ?? 0;

                    const cantidadAbonada =
                        Math.max(
                            0,
                            cantidad - cantidadCanje
                        );

                    return acc +
                        (precio * cantidadAbonada);

                }, 0
            );

        return {
            pelicula: this.peliculaSeleccionada,
            funcionId: this.funcionId,
            asientos: this.asientosSeleccionados,
            candy: this.productosCandy,
            usuario: this.usuarioInfo,
            totalEntradas,
            totalCandy,
            totalGeneral: totalEntradas + totalCandy,

            puntosDisponibles:
                this.usuarioInfo.puntosDisponibles ?? 0,

            puntosUsados:
                this.calcularPuntosUsados(),

            puntosRestantes:
                this.obtenerPuntosRestantes()
        };
    }

    calcularPuntosGanados(
        montoAbonado?: number
    ): number {

        if (!this.usuarioInfo.esRegistrado) {
            return 0;
        }

        const monto = montoAbonado ??
            this.getResumenCompra().totalGeneral;

        return Math.max(
            0,
            Math.floor(Number(monto) || 0)
        );
    }

    // ==========================================
    // CONFIRMAR COMPRA
    // ==========================================

    async confirmarYGuardarCompra(
        montoOMetodo: string | number = 'Efectivo',
        creditoAplicado: number = 0,
        montoDescuento: number = 0
    ): Promise<{
        exito: boolean;
        codigoQR?: string;
        compraId?: number;
        total?: number;
        puntosGanados?: number;
        puntosUsados?: number;
        puntosDisponibles?: number;
        error?: any;
    }> {

        try {

            await this.cargarUsuarioCompra();

            if (
                !this.funcionId ||
                this.asientosSeleccionados.length === 0
            ) {
                throw new Error(
                    'No hay una función o asientos seleccionados.'
                );
            }

            const tieneCanjes =
                this.asientosSeleccionados.some(
                    asiento => asiento.canjear
                ) ||
                this.productosCandy.some(
                    item => (item.cantidadCanje ?? 0) > 0
                );

            if (
                tieneCanjes &&
                !this.usuarioInfo.esRegistrado
            ) {
                throw new Error(
                    'Debés iniciar sesión para canjear puntos.'
                );
            }

            const puntosUsados =
                this.calcularPuntosUsados();

            if (
                puntosUsados >
                (this.usuarioInfo.puntosDisponibles ?? 0)
            ) {
                throw new Error(
                    'No tenés puntos suficientes para realizar el canje.'
                );
            }

            // Preparar entradas
            const asientos =
                this.asientosSeleccionados.map(asiento => ({
                    fila: asiento.fila.toUpperCase(),
                    columna: Number(asiento.columna),
                    canjear: asiento.canjear === true
                }));

            // Preparar productos Candy
            const productos: {
                productoId: number;
                cantidad: number;
                canjear: boolean;
            }[] = [];

            for (const item of this.productosCandy) {

                const cantidadCanje =
                    item.cantidadCanje ?? 0;

                const cantidadAbonada =
                    item.cantidad - cantidadCanje;

                if (cantidadAbonada > 0) {

                    productos.push({
                        productoId:
                            Number(item.producto.id),

                        cantidad: cantidadAbonada,
                        canjear: false
                    });
                }

                if (cantidadCanje > 0) {

                    productos.push({
                        productoId:
                            Number(item.producto.id),

                        cantidad: cantidadCanje,
                        canjear: true
                    });
                }
            }

            // Ejecutar compra atómica
            const { data, error } =
                await this.supabase.rpc(
                    'confirmar_compra',
                    {
                        p_funcion_id:
                            Number(this.funcionId),

                        p_asientos: asientos,
                        p_productos: productos,
                        p_credito: creditoAplicado
                    }
                );

            if (error) {
                throw error;
            }

            if (!data?.exito) {
                throw new Error(
                    'No se pudo confirmar la compra.'
                );
            }

            // Actualizar saldo local con el resultado del backend
            if (this.usuarioInfo.esRegistrado) {

                this.usuarioInfo.puntosDisponibles =
                    Number(
                        data.puntosDisponibles ??
                        (
                            (this.usuarioInfo.puntosDisponibles ?? 0) -
                            (Number(data.puntosUsados) || 0) +
                            (Number(data.puntosGanados) || 0)
                        )
                    );

                this.usuarioInfo.creditoDisponible =
                    Math.max(
                        0,
                        this.usuarioInfo.creditoDisponible -
                        creditoAplicado
                    );
            }

            console.log(
                'Compra registrada correctamente:',
                data
            );

            console.log('ID de compra:', data.compraId);
            console.log('Código QR:', data.codigoQR);
            console.log('Total abonado:', data.total);
            console.log('Puntos ganados:', data.puntosGanados);
            console.log('Puntos usados:', data.puntosUsados);
            console.log(
                'Puntos disponibles:',
                data.puntosDisponibles
            );

            return {
                exito: true,
                codigoQR: data.codigoQR,
                compraId: data.compraId,
                total: Number(data.total) || 0,
                puntosGanados:
                    Number(data.puntosGanados) || 0,
                puntosUsados:
                    Number(data.puntosUsados) || 0,
                puntosDisponibles:
                    this.usuarioInfo.puntosDisponibles
            };

        } catch (err) {

            console.error(
                'Error general en confirmarYGuardarCompra:',
                err
            );

            return {
                exito: false,
                error: err
            };
        }
    }

    // ==========================================
    // LIMPIAR COMPRA
    // ==========================================

    limpiar(): void {

        this.funcionId = null;
        this.fechaSeleccionada = '';
        this.horarioSeleccionado = '';
        this.idiomaSeleccionado = 'Castellano';
        this.dimensionSeleccionada = '2D';

        this.asientosSeleccionados = [];
        this.productosCandy = [];

        this.peliculaSeleccionada = null;

        this.usuarioInfo = {
            esRegistrado: false,
            creditoDisponible: 0,
            puntosDisponibles: 0
        };
    }

    // ==========================================
    // DESCUENTOS
    // ==========================================

    private calcularEdad(
        fechaNacimientoStr?: string
    ): number {

        if (!fechaNacimientoStr) return 0;

        const hoy = new Date();
        const nacimiento = new Date(fechaNacimientoStr);

        let edad =
            hoy.getFullYear() - nacimiento.getFullYear();

        const mes =
            hoy.getMonth() - nacimiento.getMonth();

        if (
            mes < 0 ||
            (
                mes === 0 &&
                hoy.getDate() < nacimiento.getDate()
            )
        ) {
            edad--;
        }

        return edad;
    }

    async calcularPorcentajeDescuento(): Promise<number> {

        if (
            !this.usuarioInfo.esRegistrado ||
            !this.usuarioInfo.id
        ) {
            return 0;
        }

        try {

            const { data: configs, error: errConfigs } =
                await this.supabase
                    .from('configuracionesAdmin')
                    .select('clave, valor');

            if (errConfigs) {
                console.error(
                    'Error al leer configuraciones desde BDD:',
                    errConfigs
                );
            }

            const itemPrimera = configs?.find(
                c => c.clave === 'descuento_primera_compra'
            );

            const itemMayorEdad = configs?.find(
                c => c.clave === 'descuento_mayor_edad'
            );

            const porcPrimeraCompra = itemPrimera
                ? Number(itemPrimera.valor)
                : 20;

            const porcMayorEdad = itemMayorEdad
                ? Number(itemMayorEdad.valor)
                : 0;

            const res = await this.supabase
                .from('compras')
                .select('id', {
                    count: 'exact',
                    head: true
                })
                .eq('usuarioId', this.usuarioInfo.id);

            const totalCompras = res.count || 0;

            let porcentajeAplicable = 0;

            if (totalCompras === 0) {

                porcentajeAplicable = Math.max(
                    porcentajeAplicable,
                    porcPrimeraCompra
                );
            }

            const edad = this.calcularEdad(
                this.usuarioInfo.fechaNacimiento
            );

            if (edad >= 60 && porcMayorEdad > 0) {

                porcentajeAplicable = Math.max(
                    porcentajeAplicable,
                    porcMayorEdad
                );
            }

            return porcentajeAplicable;

        } catch (err) {

            console.error(
                'Error calculando descuento:',
                err
            );

            return 0;
        }
    }

    async obtenerConfiguracionesDescuentos():
        Promise<ConfiguracionDescuento[]> {

        const { data, error } = await this.supabase
            .from('configuracionesAdmin')
            .select('clave, valor')
            .in('clave', [
                'descuento_primera_compra',
                'descuento_mayor_edad'
            ]);

        if (error || !data || data.length === 0) {

            return [
                {
                    clave: 'descuento_primera_compra',
                    valor: 20
                },
                {
                    clave: 'descuento_mayor_edad',
                    valor: 0
                }
            ];
        }

        return data.map(item => ({
            clave: item.clave,
            valor: Number(item.valor)
        }));
    }

    async guardarPorcentajeDescuento(
        clave: string,
        nuevoPorcentaje: number
    ): Promise<boolean> {

        try {

            const { data, error: updateError } =
                await this.supabase
                    .from('configuracionesAdmin')
                    .update({
                        valor: nuevoPorcentaje
                    })
                    .eq('clave', clave)
                    .select();

            if (updateError) {

                console.error(
                    `Error actualizando descuento ${clave}:`,
                    updateError
                );

                return false;
            }

            if (!data || data.length === 0) {

                const { error: insertError } =
                    await this.supabase
                        .from('configuracionesAdmin')
                        .insert({
                            clave,
                            valor: nuevoPorcentaje
                        });

                if (insertError) {

                    console.error(
                        `Error insertando descuento ${clave}:`,
                        insertError
                    );

                    return false;
                }
            }

            return true;

        } catch (err) {

            console.error(
                'Error general al guardar descuento:',
                err
            );

            return false;
        }
    }
}