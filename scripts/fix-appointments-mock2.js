const fs = require('fs');

let c = fs.readFileSync('src/lib/store/slices/appointments.slice.ts', 'utf8');

// For bookPublicAppointment:
// We want to replace the body of bookPublicAppointment with just the schema validation and remote call
let bookPublicStart = c.indexOf('bookPublicAppointment: async (rawInput): Promise<StoreResult> => {');
let bookPublicEnd = c.indexOf('cancelPublicAppointment: async (appointmentId: ID, phone: string): Promise<StoreResult> => {');
if (bookPublicStart !== -1 && bookPublicEnd !== -1) {
  let oldBookPublic = c.substring(bookPublicStart, bookPublicEnd);
  let newBookPublic = `bookPublicAppointment: async (rawInput): Promise<StoreResult> => {
      const parsed = publicBookingSchema.safeParse({
        ...rawInput,
        notes: rawInput.notes ?? "",
      });
      if (!parsed.success) {
        return { ok: false, error: firstZodError(parsed.error) };
      }
      const result = await postPublicBook(parsed.data);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },
    `;
  c = c.replace(oldBookPublic, newBookPublic);
}

// cancelPublicAppointment
let cancelPublicStart = c.indexOf('cancelPublicAppointment: async (appointmentId: ID, phone: string): Promise<StoreResult> => {');
let rescheduleStart = c.indexOf('reschedulePublicAppointment: async (input): Promise<StoreResult> => {');
if (cancelPublicStart !== -1 && rescheduleStart !== -1) {
  let oldCancel = c.substring(cancelPublicStart, rescheduleStart);
  let newCancel = `cancelPublicAppointment: async (appointmentId: ID, phone: string): Promise<StoreResult> => {
      const result = await postCustomerCancel(appointmentId, phone);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },
    `;
  c = c.replace(oldCancel, newCancel);
}

// reschedulePublicAppointment
let cancelPlanStart = c.indexOf('cancelCustomerPlan: async (phone: string): Promise<StoreResult> => {');
if (rescheduleStart !== -1 && cancelPlanStart !== -1) {
  let oldReschedule = c.substring(rescheduleStart, cancelPlanStart);
  let newReschedule = `reschedulePublicAppointment: async (input): Promise<StoreResult> => {
      const parsed = customerRescheduleBookingSchema.safeParse(input);
      if (!parsed.success) return { ok: false, error: firstZodError(parsed.error) };
      const result = await postCustomerReschedule(parsed.data);
      if (result.ok) await get().pullPublicCatalog();
      return result;
    },
    `;
  c = c.replace(oldReschedule, newReschedule);
}

// cancelCustomerPlan
let fetchCustomerPortalStart = c.indexOf('fetchCustomerPortalData: async (phone: string, name?: string): Promise<CustomerPortalResponse | null> => {');
if (cancelPlanStart !== -1 && fetchCustomerPortalStart !== -1) {
  let oldCancelPlan = c.substring(cancelPlanStart, fetchCustomerPortalStart);
  let newCancelPlan = `cancelCustomerPlan: async (phone: string): Promise<StoreResult> => {
      return postCustomerCancelPlan(phone);
    },
    `;
  c = c.replace(oldCancelPlan, newCancelPlan);
}

// fetchCustomerPortalData
let updateAppointmentStart = c.indexOf('updateAppointment: async (id, input) => {');
if (fetchCustomerPortalStart !== -1 && updateAppointmentStart !== -1) {
  let oldFetch = c.substring(fetchCustomerPortalStart, updateAppointmentStart);
  let newFetch = `fetchCustomerPortalData: async (phone: string, name?: string): Promise<CustomerPortalResponse | null> => {
      return fetchCustomerPortal(phone, name);
    },
    `;
  c = c.replace(oldFetch, newFetch);
}

fs.writeFileSync('src/lib/store/slices/appointments.slice.ts', c);
