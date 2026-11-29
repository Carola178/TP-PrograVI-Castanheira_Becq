import {Component, OnInit, ChangeDetectorRef} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FuncionServicio } from '../../../services/funcionServicio';
import { PeliculaServicio } from '../../../services/peliculaServicio';
import { FuncionData } from '../../../models/funcionData';
import { PeliculaData } from '../../../models/peliculaData';

@Component({
    selector: 'app-admin-funciones',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './admin-funciones.html',
    styleUrls: ['./admin-funciones.css']
    })
    export class AdminFunciones implements OnInit {

    peliculas: PeliculaData[] = [];
    funciones: FuncionData[] = [];
    cantidadesListaEspera: Record<number, number> = {};
    cargandoListaEspera: boolean = false;
    errorListaEspera: string = '';
    salas: string[] = ['Sala 1', 'Sala 2', 'Sala 3'];
    readonly MINUTOS_ENTRE_FUNCIONES = 30;
    readonly MILISEGUNDOS_POR_MINUTO = 60000;

    nuevaFuncion: Omit<FuncionData, 'id' | 'created_at'> = {
        pelicula_id: 0,
        sala: '',
        fecha: '',
        horario: '',
        estado: 'ACTIVA'
    };

    cargando: boolean = false;

    mensajeRespuesta: {
        exito: boolean;
        texto: string;
    } | null = null;

    constructor(
        private funcionServicio: FuncionServicio,
        private peliculaServicio: PeliculaServicio,
        private cdr: ChangeDetectorRef
    ) {}

    async ngOnInit(): Promise<void> {
        await this.cargarDatos();
    }

    async cargarDatos(): Promise<void> {

        this.cargando = true;

        try {

            const [peliculas, funciones] = await Promise.all([
                this.peliculaServicio.getPeliculas(),
                this.funcionServicio.obtenerTodasLasFunciones()
            ]);

            this.peliculas = peliculas;
            this.funciones = funciones;

            // Cargar cantidades de lista de espera
            await this.cargarCantidadesListaEspera();

        } catch (error) {

            console.error('Error al cargar datos:', error);

            this.mensajeRespuesta = {
                exito: false,
                texto: 'No se pudieron cargar las películas y funciones.'
            };

        } finally {

            this.cargando = false;
            this.cdr.detectChanges();

        }
    }

    obtenerTituloPelicula(peliculaId: number): string {
        const pelicula = this.peliculas.find(
        p => Number(p.id) === Number(peliculaId)
        );
        return pelicula?.titulo || 'Película no encontrada';
    }

    async guardarFuncion(): Promise<void> {
    if (this.cargando) return;
    this.mensajeRespuesta = null;

    if (
        !this.nuevaFuncion.pelicula_id ||
        !this.nuevaFuncion.fecha ||
        !this.nuevaFuncion.horario
    ) {
        this.mensajeRespuesta = {
        exito: false,
        texto: 'Debes completar todos los campos obligatorios.'
        };
        return;
    }

    const fechaHora = new Date(
        `${this.nuevaFuncion.fecha}T${this.nuevaFuncion.horario}`
    );
    if (
        Number.isNaN(fechaHora.getTime()) ||
        fechaHora.getTime() <= Date.now()
    ) {
        this.mensajeRespuesta = {
        exito: false,
        texto: 'La función debe programarse para una fecha y horario futuros.'
        };
        return;
    }
    this.cargando = true;
    try {

        this.funciones =
        await this.funcionServicio.obtenerTodasLasFunciones();
        const salaDisponible = this.obtenerSalaDisponible();

        if (!salaDisponible) {
        this.mensajeRespuesta = {
            exito: false,
            texto: 'No hay salas disponibles para la fecha y horario seleccionados.'
        };
        return;
        }

        this.nuevaFuncion.sala = salaDisponible;
        await this.funcionServicio.crearFuncion({
        ...this.nuevaFuncion,
        estado: 'ACTIVA'
        });

        this.mensajeRespuesta = {
        exito: true,
        texto: `Función creada correctamente. Sala asignada: ${salaDisponible}.`
        };

    this.limpiarFormulario();

    this.funciones =
        await this.funcionServicio.obtenerTodasLasFunciones();

    await this.cargarCantidadesListaEspera();
    } catch (error) {

        console.error('Error al guardar función:', error);
        this.mensajeRespuesta = {
        exito: false,
        texto: 'No se pudo completar la operación. Verificá el listado antes de reintentar.'
        };
    } finally {
        this.cargando = false;
        this.cdr.detectChanges();
        }
    }

    
    private existeFuncionSuperpuesta(sala: string): boolean {
        const peliculaNueva = this.peliculas.find(
            p => Number(p.id) === Number(this.nuevaFuncion.pelicula_id)
        );
        if (!peliculaNueva || peliculaNueva.duracionMinutos <= 0) {
        throw new Error('Duración de película inválida.');
    }
    
    const inicioNuevo = new Date(
        `${this.nuevaFuncion.fecha}T${this.nuevaFuncion.horario}`
    ).getTime();
    
    const finNuevo =
    inicioNuevo +
    (
        peliculaNueva.duracionMinutos +
        this.MINUTOS_ENTRE_FUNCIONES
        ) * this.MILISEGUNDOS_POR_MINUTO;

        return this.funciones.some(funcion => {
            
            // Solo verifica las funciones de la misma sala
            if (
                funcion.sala.trim().toLowerCase() !==
                sala.trim().toLowerCase() ||
        funcion.estado === 'CANCELADA'
    ) {
        return false;
        }

        const peliculaExistente = this.peliculas.find(
        p => Number(p.id) === Number(funcion.pelicula_id)
    );
    
    if (
        !peliculaExistente ||
        peliculaExistente.duracionMinutos <= 0
    ) {
        throw new Error(
            'No se pudo validar la duración de una función existente.'
        );
    }
    
    const inicioExistente = new Date(
        `${funcion.fecha}T${funcion.horario}`
    ).getTime();
    
    const finExistente =
    inicioExistente +
    (
        peliculaExistente.duracionMinutos +
        this.MINUTOS_ENTRE_FUNCIONES
    ) * this.MILISEGUNDOS_POR_MINUTO;
    
    // Verifica superposición incluyendo los 30 minutos
    return (
        inicioNuevo < finExistente &&
        finNuevo > inicioExistente
    );
});
}

    private obtenerSalaDisponible(): string | null {
    const salaDisponible = this.salas.find(
        sala => !this.existeFuncionSuperpuesta(sala)
    );
    return salaDisponible || null;
    }

    limpiarFormulario(): void {
        
            this.nuevaFuncion = {
            pelicula_id: 0,
            sala: '',
            fecha: '',
            horario: '',
            estado: 'ACTIVA'
            };
        }

        async cargarCantidadesListaEspera(): Promise<void> {

    this.cargandoListaEspera = true;
    this.errorListaEspera = '';

    try {

        const cantidades =
            await this.funcionServicio.obtenerCantidadesListaEspera();

        this.cantidadesListaEspera = {};

        cantidades.forEach(item => {

            this.cantidadesListaEspera[item.funcion_id] =
                Number(item.cantidad_en_espera);

        });

        console.log(
            'Cantidades de lista de espera:',
            this.cantidadesListaEspera
        );

    } catch (error) {

        console.error(
            'Error al cargar cantidades de lista de espera:',
            error
        );

        this.cantidadesListaEspera = {};

        this.errorListaEspera =
            'No se pudieron consultar las listas de espera.';

    } finally {

        this.cargandoListaEspera = false;
        this.cdr.detectChanges();

    }
}

    obtenerCantidadListaEspera(funcionId: number | undefined): number {

        if (funcionId == null) {
            return 0;
        }

        return this.cantidadesListaEspera[funcionId] ?? 0;
    }
}