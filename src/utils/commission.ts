import { RendezVous, Service } from '../types';

// Only services flagged as commission-eligible count toward the barber's
// cut. Products the barber merely resells (drinks, coffee...) can be
// marked partCommission: false so the barber keeps none of that portion —
// the salon keeps 100% of it instead. Defaults to eligible (true) so any
// existing service without this field keeps behaving exactly as before.
//
// rdv.serviceIds may contain the same id more than once (e.g. two
// "Protéine" treatments in one sale) — each occurrence is counted
// separately, so quantities are reflected correctly in the commission.
export function commissionableTotal(rdv: Pick<RendezVous, 'serviceIds'>, services: Service[]): number {
  return rdv.serviceIds.reduce((sum, id) => {
    const s = services.find(sv => sv.id === id);
    if (s && s.partCommission !== false) return sum + s.prix;
    return sum;
  }, 0);
}
