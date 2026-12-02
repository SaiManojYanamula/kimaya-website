// POST /api/appointment: appointment requests from the shared popup form
// (#apptForm) on all 32 pages. Validates, then forwards an HMAC-signed request
// to the hospital's Google Apps Script web app, which writes one row to the
// "Enquiries" tab. See server/appointment-api.js and apps-script/README.md.
//
// Server-only environment variables (Vercel › Settings › Environment Variables):
//   APPS_SCRIPT_URL, APPS_SCRIPT_API_SECRET, APPOINTMENT_API_MODE=PRODUCTION
import { createAppointmentHandler } from '../server/appointment-api.js';

const handle = createAppointmentHandler();

export function POST(request) {
  return handle(request);
}

// Every other method gets 405 from the shared handler.
export { POST as GET, POST as PUT, POST as PATCH, POST as DELETE, POST as OPTIONS, POST as HEAD };
