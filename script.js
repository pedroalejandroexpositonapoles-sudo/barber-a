const API_URL = 'https://script.google.com/macros/s/AKfycbyj96h5LWEEPkQdJ12Ojb5qSMYjerDw_zksig28arAkJilXwkeqqMoIjACzusVaCLnP/exec';
const SHEET_ID = '19mo2KWgyB7tdxa1br0KDw11q0z8ZoMG3BteGvMWCgu8';

function pad(n) { return String(n).padStart(2, '0'); }

function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseLocalDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatearFechaBonita(fechaStr) {
  try {
    const d = parseLocalDate(fechaStr);
    const txt = new Intl.DateTimeFormat('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).format(d);
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  } catch {
    return fechaStr;
  }
}

function limpiarHora(h) {
  const m = String(h).match(/(\d{1,2}):(\d{2})/);
  return m ? (m[1].padStart(2, '0') + ':' + m[2]) : h;
}

function mostrarVista(nombre) {
  document.getElementById('vista-reservar').style.display = nombre === 'reservar' ? 'block' : 'none';
  document.getElementById('vista-panel').style.display = nombre === 'panel' ? 'block' : 'none';
  document.querySelectorAll('.tabs a[data-vista]').forEach(a => {
    a.classList.toggle('active', a.dataset.vista === nombre);
  });
}

document.querySelectorAll('.tabs a[data-vista]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    mostrarVista(a.dataset.vista);
    if (a.dataset.vista === 'panel') {
      cargarAgendaPanel();
    }
  });
});

let seleccion = null;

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

    // Filtrar horas pasadas si es hoy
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
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      btn.disabled = false;
      return;
    }

    msg.textContent = '✅ Cita reservada (Pendiente de confirmación). ¡Te esperamos!';
    msg.className = 'msg ok';

    seleccion = null;
    document.getElementById('form-reserva').style.display = 'none';
    document.getElementById('name').value = '';
    document.getElementById('email').value = '';
    document.getElementById('phone').value = '';

    buscarDisponibilidad();
  } catch (err) {
    msg.textContent = 'Error al reservar.';
    msg.className = 'msg err';
  } finally {
    btn.disabled = false;
  }
}

// ============================================================
// PANEL DEL BARBERO
// ============================================================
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

  const filas = citas.map((c, idx) => {
    const estado = String(c.estado || 'Pendiente');
    const estadoLower = estado.toLowerCase();
    const esCancelada = estadoLower === 'cancelada';
    const esConfirmada = estadoLower === 'confirmada';

    return `
      <tr>
        <td><strong>${limpiarHora(c.hora)}</strong></td>
        <td>${c.cliente || '-'}</td>
        <td>${c.telefono || '-'}</td>
        <td>${c.email || '-'}</td>
        <td><span class="badge badge-${estadoLower}">${estado}</span></td>
        <td>
          <div class="acciones-cell">
            ${!esConfirmada && !esCancelada ? `
              <button class="btn-sm btn-sm-confirm" onclick="cambiarEstado('${c.fecha}', '${limpiarHora(c.hora)}', 'Confirmada')">
                Confirmar cita
              </button>
            ` : ''}
            ${!esCancelada ? `
              <button class="btn-sm btn-sm-cancel" onclick="cambiarEstado('${c.fecha}', '${limpiarHora(c.hora)}', 'Cancelada')">
                Cancelar cita
              </button>
            ` : ''}
            ${esCancelada ? '<span style="color:#8a8478;font-size:12px;">—</span>' : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  cont.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Hora</th>
            <th>Cliente</th>
            <th>Teléfono</th>
            <th>Email</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
  `;
}

window.cambiarEstado = async function (fecha, hora, nuevoEstado) {
  const msg = document.getElementById('msg-panel');
  msg.textContent = 'Actualizando estado...';
  msg.className = 'msg';

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'updateStatus',
        date: fecha,
        time: hora,
        status: nuevoEstado
      })
    });
    const data = await response.json();

    if (data.error) {
      msg.textContent = '❌ ' + data.error;
      msg.className = 'msg err';
      return;
    }

    msg.textContent = `✅ Cita de las ${hora} marcada como ${nuevoEstado}.`;
    msg.className = 'msg ok';
    cargarAgendaPanel();
  } catch (err) {
    msg.textContent = 'Error al actualizar la cita.';
    msg.className = 'msg err';
  }
};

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

  // Cargar disponibilidad automáticamente al abrir
  buscarDisponibilidad();
});
