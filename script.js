const API_URL = 'https://script.google.com/macros/s/AKfycbyj96h5LWEEPkQdJ12Ojb5qSMYjerDw_zksig28arAkJilXwkeqqMoIjACzusVaCLnP/exec';
const SHEET_ID = '19mo2KWgyB7tdxa1br0KDw11q0z8ZoMG3BteGvMWCgu8';

function pad(n) { return String(n).padStart(2, '0'); }
function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function limpiarHora(h) {
  const m = String(h).match(/(\d{1,2}):(\d{2})/);
  return m ? (m[1].padStart(2, '0') + ':' + m[2]) : h;
}

function mostrarVista(nombre) {
  document.getElementById('vista-reservar').style.display = nombre === 'reservar' ? 'block' : 'none';
  document.getElementById('vista-panel').style.display = nombre === 'panel' ? 'block' : 'none';
  document.querySelectorAll('nav a[data-vista]').forEach(a => {
    a.classList.toggle('active', a.dataset.vista === nombre);
  });
}

document.querySelectorAll('nav a[data-vista]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    mostrarVista(a.dataset.vista);
  });
});

let seleccion = null;

async function buscarDisponibilidad() {
  const msg = document.getElementById('msg-reservar');
  msg.textContent = 'Buscando...';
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

    renderDias(data.days);
    msg.textContent = '';
  } catch (err) {
    msg.textContent = 'Error conectando con el servidor.';
    msg.className = 'msg err';
  }
}

function renderDias(days) {
  const cont = document.getElementById('days-container');
  cont.innerHTML = '';

  Object.entries(days).forEach(([fecha, slots]) => {
    const div = document.createElement('div');
    div.className = 'day';

    const title = document.createElement('div');
    title.className = 'day-title';
    title.textContent = fecha;
    div.appendChild(title);

    if (slots.length === 0) {
      const p = document.createElement('p');
      p.style.color = '#888';
      p.style.fontSize = '13px';
      p.textContent = 'Sin turnos disponibles';
      div.appendChild(p);
    } else {
      const slotsCont = document.createElement('div');
      slotsCont.className = 'slots';

      slots.forEach((horaRaw) => {
        const hora = limpiarHora(horaRaw);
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
  document.querySelectorAll('.slot.selected').forEach((s) => s.classList.remove('selected'));
  btn.classList.add('selected');
  seleccion = { fecha, hora };
  document.getElementById('form-reserva').style.display = 'block';
  document.getElementById('selected-info').textContent = `Reservando: ${fecha} a las ${hora}`;
}

async function confirmarReserva() {
  if (!seleccion) return;

  const msg = document.getElementById('msg-reservar');
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const phone = document.getElementById('phone').value.trim();

  if (!name || !email) {
    msg.textContent = 'Nombre y email son obligatorios';
    msg.className = 'msg err';
    return;
  }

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
      return;
    }

    msg.textContent = '✅ Cita reservada. ¡Te esperamos!';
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
  }
}

async function cargarAgendaPanel() {
  const msg = document.getElementById('msg-panel');
  const fecha = document.getElementById('fecha-panel').value;

  if (!fecha) {
    msg.textContent = 'Elige una fecha';
    msg.className = 'msg err';
    return;
  }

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

    renderTablaPanel(data.citas || []);
    msg.textContent = '';
  } catch (err) {
    msg.textContent = 'Error conectando con el servidor.';
    msg.className = 'msg err';
  }
}

function renderTablaPanel(citas) {
  const cont = document.getElementById('tabla-container');

  if (citas.length === 0) {
    cont.innerHTML = '<p style="color:#888;margin-top:16px;">Sin citas para este día</p>';
    return;
  }

  const filas = citas.map(c => `
    <tr>
      <td>${limpiarHora(c.hora)}</td>
      <td>${c.cliente}</td>
      <td>${c.telefono || '-'}</td>
      <td>${c.email || '-'}</td>
      <td>${c.estado}</td>
    </tr>
  `).join('');

  cont.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Hora</th>
          <th>Cliente</th>
          <th>Teléfono</th>
          <th>Email</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
    </table>
  `;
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
  document.getElementById('btn-abrir-excel').onclick = () => {
    window.open(`https://docs.google.com/spreadsheets/d/${SHEET_ID}`, '_blank');
  };
});
