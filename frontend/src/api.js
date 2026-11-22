const getJson = async (url) => {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Request failed');
  return body;
};

export const fetchServices = () => getJson('/services');

export const fetchSlots = ({ serviceId, date }) => {
  const params = new URLSearchParams();
  if (serviceId) params.set('serviceId', serviceId);
  if (date) params.set('date', date);
  return getJson(`/slots?${params}`);
};