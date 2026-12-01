import { request } from './bookingApi';

export const fetchServices = () => request('/services');

export const fetchSlots = ({ serviceId, date, token }) => {
  const params = new URLSearchParams();

  if (serviceId) params.set('serviceId', serviceId);
  if (date) params.set('date', date);

  return request(`/slots?${params}`, token);
};
