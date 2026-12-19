const API_URL = 'https://script.google.com/macros/s/AKfycbw-ETahLlwEtYtKDwEnygfQz4Sj3QnvtV9-HSgA8yQSbl619cdzl4AgF535zhPC93cJ/exec';
const SHEET_ID = '19mo2KWgyB7tdxa1br0KDw11q0z8ZoMG3BteGvMWCgu8';
const STORAGE_KEY = 'avilas_cita_activa';
const PANEL_PASS = '123456';

function pad(n) { return String(n).padStart(2, '0'); }
function toDateStr(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseLocalDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function formatearFechaBonita(fechaStr) {
  try {
    const d = parseLocalDate(fechaStr);
    const txt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  } catch { return fechaStr; }
}
function limpiarHora(h) {
  const m = String(h).match(/(\d{1,2}):(\d{2})/);
  return m ? (m[1].padStart(2, '0') + ':' + m[2]) : h;
}

function guardarCitaActiva(cita) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cita)); } catch (e) {}
}
function leerCitaActiva() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function limpiarCitaActiva() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
}

let citaActiva = null;
let seleccion = null;

function mostrarVista(nombre) {
  document.getElementById('vista-reservar').style.display = nombre === 'reservar' ? 'block' : 'none';
  document.getElementById('vista-panel').style.display = nombre === 'panel' ? 'block' : 'none';
  document.querySelectorAll('.tabs a[data-vista]').forEach(a => {
    a.classList.toggle('active', a.dataset.vista === nombre);
  });
  if (nombre === 'panel') {
    verificarBloqueoPanel();
  }
}

function verificarBloqueoPanel() {
  const authed = sessionStorage.getItem('avilas_barber_auth') === 'ok';
  document.getElementById('panel-lock').style.display = authed ? 'none' : 'block';
  document.getElementById('panel-content').style.display = authed ? 'block' : 'none';
  if (authed) {
    cargarAgendaPanel();
  }
}

document.querySelectorAll('.tabs a[data-vista]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    mostrarVista(a.dataset.vista);
  });
});

function mostrarBuscador() {
  document.getElementById('buscar-container').style.display = 'block';
  document.getElementById('mi-cita-container').style.display = 'none';
}
function mostrarMiCitaPanel() {
  document.getElementById('buscar-container').style.display = 'none';
  document.getElementById('mi-cita-container').style.display = 'block';
}

function renderMiCita(cita) {
  mostrarMiCitaPanel();
  const det = document.getElementById('mi-cita-detalles');
  const stamp = document.getElementById('mi-cita-stamp');
  const btnConfirmar = document.getElementById('btn-cliente-confirmar');
  const btnCancelar = document.getElementById('btn-cliente-cancelar');

  const estado = String(cita.estado || 'Pendiente');
  const estadoLower = estado.toLowerCase();

  det.innerHTML = `
    <p><strong>Fecha:</strong> ${formatearFechaBonita(cita.fecha)}</p>
    <p><strong>Hora:</strong> ${limpiarHora(cita.hora)}</p>
    <p><strong>Cliente:</strong> ${cita.cliente || '-'}</p>
    <p><strong>Email:</strong> ${cita.email || '-'}</p>
    <p><strong>Teléfono:</strong> ${cita.telefono || '-'}</p>
    <p><strong>Estado:</strong> <span class="badge badge-${estadoLower}">${estado}</span></p>
  `;

  if (estadoLower === 'confirmada') {
    stamp.style.display = 'inline-block';
    stamp.textContent = '✓ Cita confirmada';
    btnConfirmar.style.display = 'none';
    btnCancelar.style.display = 'inline-flex';
  } else {
    stamp.style.display = 'none';
    btnConfirmar.style.display = 'inline-flex';
    btnCancelar.style.display = 'inline-flex';
  }
}

async function buscarDisponibilidad() {
  const msg = document.getElementById('msg-reservar');
  msg.textContent = 'Buscando turnos...';
  msg.className = 'msg';

  const from = document.getElementById('from').value;
  const to = document.getElementById('to').value;
  if (!from || !to) {
    msg.textContent = 'Elige un rango de fechas';
    msg.className = 'msg err';
    return;
  }

  try {
    const response = await fetch(`${API_URL}?action=getAvailability&from=${from}&to=${to}`);
    const data = await response.json();
    if (data.error) {
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }
    renderDias(data.days || {});
    msg.textContent = '';
  } catch (err) {
    msg.textContent = 'Error conectando con el servidor.';
    msg.className = 'msg err';
  }
}

function renderDias(days) {
  const cont = document.getElementById('days-container');
  cont.innerHTML = '';
  const hoyStr = toDateStr(new Date());
  const ahora = new Date();
  const ahoraMin = ahora.getHours() * 60 + ahora.getMinutes();

  Object.entries(days).forEach(([fecha, slotsRaw]) => {
    const div = document.createElement('div');
    div.className = 'day';
    const title = document.createElement('div');
    title.className = 'day-title';
    title.textContent = formatearFechaBonita(fecha);
    div.appendChild(title);

    let slots = slotsRaw.map(limpiarHora);
    if (fecha === hoyStr) {
      slots = slots.filter(h => {
        const [hh, mm] = h.split(':').map(Number);
        return (hh * 60 + mm) > ahoraMin;
      });
    }

    if (slots.length === 0) {
      const p = document.createElement('p');
      p.style.color = '#8a8478';
      p.style.fontSize = '13px';
      p.textContent = 'Sin turnos disponibles';
      div.appendChild(p);
    } else {
      const slotsCont = document.createElement('div');
      slotsCont.className = 'slots';
      slots.forEach((hora) => {
        const btn = document.createElement('button');
        btn.className = 'slot';
        btn.textContent = hora;
        btn.onclick = () => seleccionarTurno(fecha, hora, btn);
        slotsCont.appendChild(btn);
      });
      div.appendChild(slotsCont);
    }
    cont.appendChild(div);
  });
}

function seleccionarTurno(fecha, hora, btn) {
  document.querySelectorAll('.slot.selected').forEach(s => s.classList.remove('selected'));
  btn.classList.add('selected');
  seleccion = { fecha, hora };
  document.getElementById('form-reserva').style.display = 'block';
  document.getElementById('selected-info').textContent =
    `Reservando: ${formatearFechaBonita(fecha)} a las ${hora} (Corte · 1h)`;
}

async function confirmarReserva() {
  if (!seleccion) return;
  const msg = document.getElementById('msg-reservar');
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const phone = document.getElementById('phone').value.trim();
  const btn = document.getElementById('btn-reservar');

  if (!name || !email) {
    msg.textContent = 'Nombre y email son obligatorios';
    msg.className = 'msg err';
    return;
  }

  btn.disabled = true;
  msg.textContent = 'Reservando...';
  msg.className = 'msg';

  const payload = {
    action: 'book',
    date: seleccion.fecha,
    time: seleccion.hora,
    clientName: name,
    clientEmail: email,
    clientPhone: phone
  };

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (data.error) {
      if (data.cita) {
        citaActiva = data.cita;
        guardarCitaActiva(citaActiva);
        renderMiCita(citaActiva);
        document.getElementById('msg-mi-cita').textContent = 'ℹ️ ' + data.error;
        document.getElementById('msg-mi-cita').className = 'msg';
        return;
      }
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }

    const nuevaCita = data.cita || {
      fecha: seleccion.fecha,
      hora: seleccion.hora,
      cliente: name,
      email: email,
      telefono: phone,
      estado: 'Pendiente'
    };

    citaActiva = nuevaCita;
    guardarCitaActiva(citaActiva);
    renderMiCita(citaActiva);

    const msgMi = document.getElementById('msg-mi-cita');
    msgMi.textContent = '✅ Ya reservaste tu cita. Puedes confirmarla o cancelarla.';
    msgMi.className = 'msg ok';

    seleccion = null;
    document.getElementById('form-reserva').style.display = 'none';
    document.getElementById('name').value = '';
    document.getElementById('email').value = '';
    document.getElementById('phone').value = '';
    document.getElementById('msg-reservar').textContent = '';
  } catch (err) {
    msg.textContent = 'Error al reservar.';
    msg.className = 'msg err';
  } finally {
    btn.disabled = false;
  }
}

async function confirmarCitaCliente() {
  if (!citaActiva) return;
  const msg = document.getElementById('msg-mi-cita');
  msg.textContent = 'Confirmando...';
  msg.className = 'msg';

  const payload = {
    action: 'updateStatus',
    date: citaActiva.fecha,
    time: limpiarHora(citaActiva.hora),
    email: citaActiva.email,
    status: 'Confirmada'
  };

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.error) {
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }

    citaActiva.estado = 'Confirmada';
    guardarCitaActiva(citaActiva);
    renderMiCita(citaActiva);
    msg.textContent = '✅ Tu cita quedó confirmada.';
    msg.className = 'msg ok';
  } catch (err) {
    msg.textContent = 'Error al confirmar.';
    msg.className = 'msg err';
  }
}

async function cancelarCitaCliente() {
  if (!citaActiva) return;
  if (!confirm('¿Seguro que deseas cancelar tu cita?')) return;
  const msg = document.getElementById('msg-mi-cita');
  msg.textContent = 'Cancelando...';
  msg.className = 'msg';

  const payload = {
    action: 'updateStatus',
    date: citaActiva.fecha,
    time: limpiarHora(citaActiva.hora),
    email: citaActiva.email,
    status: 'Cancelada'
  };

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.error) {
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }

    limpiarCitaActiva();
    citaActiva = null;
    mostrarBuscador();
    const msgRes = document.getElementById('msg-reservar');
    msgRes.textContent = 'Cita cancelada. Ya puedes elegir otro turno.';
    msgRes.className = 'msg ok';
    buscarDisponibilidad();
  } catch (err) {
    msg.textContent = 'Error al cancelar.';
    msg.className = 'msg err';
  }
}

async function verificarCitaAlCargar() {
  const guardada = leerCitaActiva();
  if (!guardada) {
    mostrarBuscador();
    return;
  }
  citaActiva = guardada;
  renderMiCita(citaActiva);
  try {
    const url = `${API_URL}?action=getAppointment&date=${encodeURIComponent(guardada.fecha)}&time=${encodeURIComponent(limpiarHora(guardada.hora))}&email=${encodeURIComponent(guardada.email)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.cita && String(data.cita.estado).toLowerCase() !== 'cancelada') {
      citaActiva = data.cita;
      guardarCitaActiva(citaActiva);
      renderMiCita(citaActiva);
    } else {
      limpiarCitaActiva();
      citaActiva = null;
      mostrarBuscador();
    }
  } catch (e) {}
}

async function cargarAgendaPanel() {
  const msg = document.getElementById('msg-panel');
  const fecha = document.getElementById('fecha-panel').value;
  if (!fecha) {
    msg.textContent = 'Elige una fecha';
    msg.className = 'msg err';
    return;
  }
  const exportUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`;
  document.getElementById('btn-descargar-excel').href = exportUrl;
  document.getElementById('btn-abrir-excel').href = `https://docs.google.com/spreadsheets/d/${SHEET_ID}`;

  msg.textContent = 'Cargando...';
  msg.className = 'msg';
  try {
    const response = await fetch(`${API_URL}?action=listAppointments&date=${fecha}`);
    const data = await response.json();
    if (data.error) {
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }
    const citas = data.citas || [];
    renderResumenPanel(citas);
    renderTablaPanel(citas);
    msg.textContent = '';
  } catch (err) {
    msg.textContent = 'Error conectando con el servidor.';
    msg.className = 'msg err';
  }
}

function renderResumenPanel(citas) {
  const cont = document.getElementById('resumen-panel');
  const total = citas.length;
  const pendientes = citas.filter(c => String(c.estado).toLowerCase() === 'pendiente').length;
  const confirmadas = citas.filter(c => String(c.estado).toLowerCase() === 'confirmada').length;
  const canceladas = citas.filter(c => String(c.estado).toLowerCase() === 'cancelada').length;
  cont.innerHTML = `
    <div class="stat-card"><div class="num">${total}</div><div class="lbl">Citas del día</div></div>
    <div class="stat-card"><div class="num">${pendientes}</div><div class="lbl">Pendientes</div></div>
    <div class="stat-card"><div class="num">${confirmadas}</div><div class="lbl">Confirmadas</div></div>
    <div class="stat-card"><div class="num">${canceladas}</div><div class="lbl">Canceladas</div></div>
  `;
}

function renderTablaPanel(citas) {
  const cont = document.getElementById('tabla-container');
  if (citas.length === 0) {
    cont.innerHTML = '<p style="color:#8a8478;margin-top:16px;">Sin citas para este día</p>';
    return;
  }
  const filas = citas.map(c => {
    const estado = String(c.estado || 'Pendiente');
    const estadoLower = estado.toLowerCase();
    return `
      <tr>
        <td><strong>${limpiarHora(c.hora)}</strong></td>
        <td>${c.cliente || '-'}</td>
        <td>${c.telefono || '-'}</td>
        <td>${c.email || '-'}</td>
        <td><span class="badge badge-${estadoLower}">${estado}</span></td>
      </tr>
    `;
  }).join('');
  cont.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Hora</th><th>Cliente</th><th>Teléfono</th><th>Email</th><th>Estado</th></tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
  `;
}

function moverFechaPanel(dias) {
  const input = document.getElementById('fecha-panel');
  const actual = input.value ? parseLocalDate(input.value) : new Date();
  actual.setDate(actual.getDate() + dias);
  input.value = toDateStr(actual);
  cargarAgendaPanel();
}

window.addEventListener('DOMContentLoaded', () => {
  const hoy = new Date();
  const en7 = new Date(Date.now() + 7 * 86400000);

  document.getElementById('from').value = toDateStr(hoy);
  document.getElementById('to').value = toDateStr(en7);
  document.getElementById('fecha-panel').value = toDateStr(hoy);

  document.getElementById('btn-buscar').onclick = buscarDisponibilidad;
  document.getElementById('btn-reservar').onclick = confirmarReserva;
  document.getElementById('btn-ver-agenda').onclick = cargarAgendaPanel;
  document.getElementById('fecha-panel').onchange = cargarAgendaPanel;
  document.getElementById('btn-dia-anterior').onclick = () => moverFechaPanel(-1);
  document.getElementById('btn-dia-siguiente').onclick = () => moverFechaPanel(1);
  document.getElementById('btn-cliente-confirmar').onclick = confirmarCitaCliente;
  document.getElementById('btn-cliente-cancelar').onclick = cancelarCitaCliente;

  // Contraseña del panel
  document.getElementById('btn-panel-unlock').onclick = () => {
    const pass = document.getElementById('panel-password').value.trim();
    const msg = document.getElementById('msg-panel-lock');
    if (pass === PANEL_PASS) {
      sessionStorage.setItem('avilas_barber_auth', 'ok');
      document.getElementById('panel-password').value = '';
      msg.textContent = '';
      verificarBloqueoPanel();
    } else {
      msg.textContent = '❌ Contraseña incorrecta';
      msg.className = 'msg err';
    }
  };

  document.getElementById('btn-panel-bloquear').onclick = () => {
    sessionStorage.removeItem('avilas_barber_auth');
    verificarBloqueoPanel();
  };

  verificarCitaAlCargar();
  buscarDisponibilidad();
});
