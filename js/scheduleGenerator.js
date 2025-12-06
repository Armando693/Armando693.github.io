// Algoritmo IA para generación de horarios usando Google Gemini
import { GEMINI_CONFIG } from "./api.js";

class ScheduleGenerator {

    constructor(config, peliculas) {
        this.config = config;
        this.peliculas = peliculas;
        this.horario = [];
        this.reglasNegocio = this.definirReglasNegocio();
        this.geminiApiKey = GEMINI_CONFIG.apiKey;
        this.geminiUrl = GEMINI_CONFIG.url;
    }

    definirReglasNegocio() {
        return {
            tiempoEntreFunciones: 40, // minutos
            maxFuncionesPorSala: 4,
            horaApertura: this.config.horaApertura,
            horaCierre: this.config.horaCierre,
            clasificacionRestricciones: {
                'D': { horaMinima: '18:00' }
            },
            preferenciasHorario: {
                estrenos: ['19:00', '20:00', '21:00'],
                infantiles: ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00'],
                primeTime: ['19:00', '20:00', '21:00', '22:00']
            }
        };
    }

    async generarHorarioDia(dia) {
        console.log(`Generando horario para ${dia} con Gemini AI...`);

        try {
            // Intentar con Gemini AI primero
            const horarioIA = await this.generarHorarioDiaConGemini(dia);
            if (horarioIA && horarioIA.length > 0) {
                this.horario = horarioIA;
                console.log(`Horario para ${dia} generado con Gemini:`, this.horario);
                return this.horario;
            }
        } catch (error) {
            console.warn(`Error con Gemini AI para ${dia}, usando algoritmo local:`, error);
        }

        // Fallback al algoritmo local
        return this.generarHorarioDiaLocal(dia);
    }

    async generarHorarioDiaConGemini(dia) {
        const prompt = this.crearPromptGemini(dia);

        const response = await fetch(`${this.geminiUrl}?key=${this.geminiApiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: prompt
                    }]
                }],
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2000,
                    topP: 0.8,
                    topK: 40
                }
            })
        });

        if (!response.ok) {
            throw new Error(`Error Gemini API: ${response.status}`);
        }

        const data = await response.json();
        const respuesta = data.candidates[0].content.parts[0].text;

        return this.procesarRespuestaGemini(respuesta, dia);
    }

    crearPromptGemini(dia) {
        return `
                Eres un experto programador de horarios de cine. Debes generar un horario PERFECTAMENTE ORDENADO siguiendo un patrón estricto de tiempos.

                OBJETIVO:
                Generar funciones para el día ${dia} respetando TODAS las reglas siguientes.

                REGLAS ESTRUCTURALES (MUY IMPORTANTES):
                1. La PRIMERA función del día siempre inicia exactamente a las ${this.config.horaApertura}.
                2. Cada función inicia exactamente **40 minutos después** de la función anterior SIN IMPORTAR la sala.
                3. La asignación de salas es cíclica con el siguiente patrón repetitivo:
                Sala 1 → Sala 2 → Sala 3 → Sala 4 → Sala 1 → Sala 2 ...
                4. Cada función debe tener:
                - inicio (HH:MM)
                - fin (inicio + duración)
                - sala (según el ciclo)
                - película asignada válida para la sala
                5. Continúa generando funciones hasta que la ultima función comience exactamente a las ${this.config.horaCierre}
                6. Si una película tiene múltiples salas asignadas, puede programarse en cualquiera de ellas, pero NO debe programar funciones simultáneas de la misma película en diferentes salas.
                7. No debe asiganar películas fuera de las salas permitidas.

                REGLAS DE NEGOCIO:
                - Películas con clasificación "D" solo después de las 18:00.
                - Películas infantiles entre 11:00 y 17:00.
                - Películas con popularidad 8+ preferentemente entre 19:00 y 22:00.
                - Una sala solo puede proyectar películas incluidas en "salasAsignadas".

                PELÍCULAS DISPONIBLES:
                ${this.peliculas.map((p, index) => `
                ${index + 1}. "${p.titulo}" (${p.duracion} minutos)
                - Clasificación: ${p.clasificacion}
                - Generos: ${p.generos.join(', ')}
                - Formato: ${p.formatos}
                - Versión: ${p.version}
                - Popularidad: ${p.popularidad}
                - Salas permitidas: ${p.salasAsignadas.join(', ')}
                `).join('')}

                REQUISITOS DE SALIDA:
                - Genera SOLO un array JSON.
                - Sin explicaciones, sin texto adicional, sin comentarios.
                - Ejemplo del formato:
                [
                {
                    "dia": "${dia}",
                    "inicio": "12:00",
                    "fin": "14:10",
                    "sala": 1,
                    "pelicula": "Ejemplo",
                    "formato": "2D",
                    "version": "Sub"
                }
                ]

                Devuelve únicamente el array JSON, nada más.
            `;
    }


    procesarRespuestaGemini(respuesta, dia) {
        try {
            // Limpiar la respuesta y extraer JSON
            const jsonMatch = respuesta.match(/\[\s*{[\s\S]*}\s*\]/);
            if (!jsonMatch) {
                throw new Error('No se encontró JSON en la respuesta');
            }

            let horario = JSON.parse(jsonMatch[0]);

            // Validar y completar datos
            horario = horario.map(funcion => {
                const pelicula = this.peliculas.find(p => p.titulo === funcion.pelicula);
                if (!pelicula) {
                    throw new Error(`Película no encontrada: ${funcion.pelicula}`);
                }

                return {
                    id: this.generarIdUnico(),
                    dia: dia,
                    inicio: funcion.inicio,
                    fin: funcion.fin,
                    sala: parseInt(funcion.sala),
                    pelicula: pelicula.titulo,
                    formato: funcion.formato || pelicula.formatos,
                    version: funcion.version || pelicula.version,
                    duracion: pelicula.duracion,
                    clasificacion: pelicula.clasificacion,
                    generos: pelicula.generos,
                    popularidad: pelicula.popularidad
                };
            });

            return horario;

        } catch (error) {
            console.error('Error procesando respuesta de Gemini:', error);
            throw new Error(`Error procesando IA: ${error.message}`);
        }
    }

    // Normalización HH:mm para evitar errores
    normalizarHora(hora) {
        if (!hora) return "00:00";
        let [h, m] = hora.split(":").map(Number);
        h = isNaN(h) ? 0 : h;
        m = isNaN(m) ? 0 : m;

        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }

    // Convierte "HH:mm" a minutos totales
    convertirMinutos(hora) {
        const [h, m] = hora.split(":").map(Number);
        return (h * 60) + m;
    }

    // Compara horas manejando cruces de medianoche
    compararHorasSegura(h1, h2) {
        let t1 = this.convertirMinutos(h1);
        let t2 = this.convertirMinutos(h2);

        // Si la hora 2 es "menor" que la 1, significa que cruzó el día (00:xx)
        if (t2 < t1) t2 += 1440;

        return t1 - t2;  // negativo si h1 < h2
    }

    horaAMinutos(hora) {
        if (!hora || !hora.includes(":")) return 0;
        const [h, m] = hora.split(":").map(n => parseInt(n, 10));
        return (h * 60 + m) % (24 * 60);
    }


    generarHorarioDiaLocal(dia) {
        console.log(`Generando horario local con carrusel de salas para ${dia}`);

        this.horario = [];

        // Orden de salas como en tu ejemplo
        const salasCarrusel = [4, 1, 2, 3];
        let indexSala = 0;

        // Hora global del cine
        let horaActual = this.reglasNegocio.horaApertura;

        // Ordenar películas por popularidad
        const peliculasOrdenadas = [...this.peliculas].sort((a, b) => b.popularidad - a.popularidad);

        // Ciclo hasta que ya no se puedan agregar funciones
        while (this.compararHoras(horaActual, this.reglasNegocio.horaCierre) < 0) {

            // Determinar sala según carrusel
            const sala = salasCarrusel[indexSala];

            // Elegir película óptima
            const pelicula = this.seleccionarPeliculaOptima(
                peliculasOrdenadas,
                horaActual,
                sala,
                dia
            );

            if (pelicula) {
                const duracion = pelicula.duracion;
                const horaFin = this.sumarMinutosAHora(horaActual, duracion);

                // Agregar función
                this.horario.push({
                    id: this.generarIdUnico(),
                    dia,
                    inicio: horaActual,
                    fin: horaFin,
                    sala,
                    pelicula: pelicula.titulo,
                    formato: pelicula.formatos,
                    version: pelicula.version,
                    duracion: pelicula.duracion,
                    clasificacion: pelicula.clasificacion,
                    generos: pelicula.generos,
                    popularidad: pelicula.popularidad
                });
            }

            // Aumentar hora global +40 minutos
            horaActual = this.sumarMinutosAHora(horaActual, this.reglasNegocio.tiempoEntreFunciones);

            // Avanzar sala del carrusel
            indexSala = (indexSala + 1) % salasCarrusel.length;
        }

        return this.horario;
    }


    esFinDeSemana(dia) {
        return ['Sábado', 'Domingo'].includes(dia);
    }

    // Mantener los métodos auxiliares existentes
    puedeAgregarFuncion(hora, sala) {
        const horaCierre = this.reglasNegocio.horaCierre;
        return this.compararHoras(hora, horaCierre) < 0;
    }

    seleccionarPeliculaOptima(peliculas, hora, sala, dia) {
        const peliculasDisponibles = peliculas.filter(p =>
            p.salasAsignadas.includes(sala) &&
            this.esHorarioAdecuado(p, hora, dia)
        );

        if (peliculasDisponibles.length === 0) return null;

        return this.aplicarAlgoritmoSeleccion(peliculasDisponibles, hora, dia);
    }

    aplicarAlgoritmoSeleccion(peliculas, hora, dia) {
        const peliculasConScore = peliculas.map(pelicula => {
            let score = pelicula.popularidad;

            if (this.esPrimeTime(hora) && pelicula.popularidad >= 8) {
                score += 3;
            }

            if (this.esHorarioInfantil(hora) && pelicula.generos.includes('infantil')) {
                score += 2;
            }

            if (this.esFinDeSemana(dia) && this.esPrimeTime(hora)) {
                score += 2;
            }

            return { pelicula, score };
        });

        peliculasConScore.sort((a, b) => b.score - a.score);
        return peliculasConScore[0]?.pelicula || null;
    }

    crearHorarioFuncion(pelicula, horaInicio, sala, dia) {
        const duracion = pelicula.duracion;
        const horaFin = this.sumarMinutosAHora(horaInicio, duracion);

        return {
            id: this.generarIdUnico(),
            dia: dia,
            inicio: horaInicio,
            fin: horaFin,
            sala: sala,
            pelicula: pelicula.titulo,
            formato: pelicula.formatos,
            version: pelicula.version,
            duracion: duracion,
            clasificacion: pelicula.clasificacion,
            generos: pelicula.generos,
            popularidad: pelicula.popularidad
        };
    }

    esHorarioAdecuado(pelicula, hora, dia) {
        if (pelicula.clasificacion === 'D') {
            return this.compararHoras(hora, '18:00') >= 0;
        }

        if (pelicula.generos.includes('infantil')) {
            return this.esHorarioInfantil(hora);
        }

        return true;
    }

    esPrimeTime(hora) {
        return this.reglasNegocio.preferenciasHorario.primeTime.some(primeHora =>
            this.compararHoras(hora, primeHora) >= 0
        );
    }

    esHorarioInfantil(hora) {
        return this.reglasNegocio.preferenciasHorario.infantiles.some(infantilHora =>
            this.compararHoras(hora, infantilHora) >= 0
        );
    }

    calcularSiguienteHora(horaActual, duracionPelicula) {
        const tiempoTotal = duracionPelicula + this.reglasNegocio.tiempoEntreFunciones;
        return this.sumarMinutosAHora(horaActual, tiempoTotal);
    }

    sumarMinutosAHora(hora, minutos) {
        const [horas, minutosActual] = hora.split(':').map(Number);
        const totalMinutos = horas * 60 + minutosActual + minutos;
        const nuevasHoras = Math.floor(totalMinutos / 60) % 24;
        const nuevosMinutos = totalMinutos % 60;
        return `${nuevasHoras.toString().padStart(2, '0')}:${nuevosMinutos.toString().padStart(2, '0')}`;
    }

    compararHoras(hora1, hora2) {
        const [h1, m1] = hora1.split(':').map(Number);
        const [h2, m2] = hora2.split(':').map(Number);
        return (h1 * 60 + m1) - (h2 * 60 + m2);
    }

    generarIdUnico() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    optimizarHorario(horarioActual) {
        return horarioActual.map(funcion => {
            if (this.esPrimeTime(funcion.inicio) && funcion.popularidad < 7) {
                const nuevoInicio = this.sumarMinutosAHora(funcion.inicio, -60);
                if (this.compararHoras(nuevoInicio, this.reglasNegocio.horaApertura) >= 0) {
                    return {
                        ...funcion,
                        inicio: nuevoInicio,
                        fin: this.sumarMinutosAHora(nuevoInicio, funcion.duracion)
                    };
                }
            }
            return funcion;
        }).filter(Boolean);
    }
}

// Funciones globales actualizadas
window.generarHorarioDiaIA = async function (config, peliculas, dia) {
    const generador = new ScheduleGenerator(config, peliculas);
    return await generador.generarHorarioDia(dia);
};

// Función legacy para compatibilidad (genera solo Lunes)
window.generarHorarioIA = async function (config, peliculas) {
    const generador = new ScheduleGenerator(config, peliculas);
    return await generador.generarHorarioDia('Lunes');
};