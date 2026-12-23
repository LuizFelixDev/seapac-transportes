import React, { useState, useEffect } from 'react';
import { X, RefreshCw, Loader2, AlertTriangle, Eye, EyeOff, Plus, Handshake, Copy, Check } from 'lucide-react';
import MapPickerModal from './MapPickerModal';
import { parseVehicleObservations, addObservationToVehicle } from '@/lib/vehicleUtils';

export default function TripFormModal({ isOpen, onClose, onSubmit, trip, lastTrip, drivers, vehicles = [], trips = [], onAddVehicle, onUpdateVehicle, onOpenVehicleObsModal, activeVehicleId, currentUser }) {
  const [date, setDate] = useState('');
  const [driver, setDriver] = useState('');
  const [routeFrom, setRouteFrom] = useState('');
  const [routeTo, setRouteTo] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [departureKm, setDepartureKm] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [arrivalKm, setArrivalKm] = useState('');
  const [isPartial, setIsPartial] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Shortcut Vehicle Observation state
  const [newVehicleObs, setNewVehicleObs] = useState('');

  // Refueling fields
  const [hasRefuel, setHasRefuel] = useState(false);
  const [refuelKm, setRefuelKm] = useState('');
  const [refuelLiters, setRefuelLiters] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [gasStationId, setGasStationId] = useState('');
  const [gasStations, setGasStations] = useState([]);
  const [revealedAgreementStationId, setRevealedAgreementStationId] = useState(null);
  const [copiedAgreementStationId, setCopiedAgreementStationId] = useState(null);
  const [error, setError] = useState('');

  // Load registered gas stations when refuel section is enabled
  useEffect(() => {
    if (!hasRefuel || !isOpen) return;
    fetch('/api/gas-stations')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setGasStations(Array.isArray(data) ? data : []))
      .catch((err) => console.error('Erro ao carregar postos:', err));
  }, [hasRefuel, isOpen]);

  // Preço do litro: mantém o preço gravado na viagem (edição) se posto/combustível não mudaram;
  // caso contrário usa o preço atual do posto selecionado
  const selectedStation = gasStations.find((s) => s.id === gasStationId);
  const keepStoredPrice = trip && trip.fuelUnitPrice && trip.gasStationId === gasStationId && trip.fuelType === fuelType;
  // Preço cadastrado no posto para o combustível selecionado (gasolina por padrão)
  const stationPrice = selectedStation
    ? Number(fuelType === 'A' ? selectedStation.ethanolPrice : selectedStation.gasolinePrice) || null
    : null;
  const defaultUnitPrice = keepStoredPrice ? Number(trip.fuelUnitPrice) : stationPrice;

  // Valor por litro editável; volta ao padrão sempre que posto/combustível mudam
  const [unitPriceInput, setUnitPriceInput] = useState('');
  useEffect(() => {
    setUnitPriceInput(defaultUnitPrice ? String(defaultUnitPrice) : '');
  }, [gasStationId, fuelType, defaultUnitPrice]);

  const fuelUnitPrice = Number(unitPriceInput) > 0 ? Number(Number(unitPriceInput).toFixed(3)) : null;
  const priceChangedFromStation = !!(selectedStation && fuelUnitPrice && fuelUnitPrice !== Number(Number(stationPrice || 0).toFixed(3)));
  const fuelCost = fuelUnitPrice && Number(refuelLiters) > 0
    ? Number((Number(refuelLiters) * fuelUnitPrice).toFixed(2))
    : null;
  const formatBRL = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // Map and Geolocation fields
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [mapTarget, setMapTarget] = useState(null); // 'from' or 'to'
  const [loadingLoc, setLoadingLoc] = useState(null); // 'from', 'to' or null

  // Coordinate and distance estimation fields
  const [fromCoords, setFromCoords] = useState(null);
  const [toCoords, setToCoords] = useState(null);
  const [estimatedKm, setEstimatedKm] = useState(null);

  // Vehicle selection and quick-add states
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [showQuickVehicle, setShowQuickVehicle] = useState(false);
  const [newVName, setNewVName] = useState('');
  const [newVPlate, setNewVPlate] = useState('');
  const [newVInstitution, setNewVInstitution] = useState('');

  const handleQuickAddVehicle = async () => {
    if (!newVName || !newVPlate || !newVInstitution) {
      alert('Por favor, preencha o Nome, Placa e Instituição para cadastrar o veículo.');
      return;
    }
    try {
      const created = await onAddVehicle({
        name: newVName,
        plate: newVPlate,
        institution: newVInstitution,
        insurance: 'Dados Seguro: --------',
        address: 'Endereço não informado',
        obs: ''
      });
      if (created && created.id) {
        setSelectedVehicleId(created.id);
        setNewVName('');
        setNewVPlate('');
        setNewVInstitution('');
        setShowQuickVehicle(false);
      }
    } catch (err) {
      console.error('Error quickly adding vehicle:', err);
    }
  };

  // Fetch driving distance from OSRM when both coordinates are available
  useEffect(() => {
    if (!fromCoords || !toCoords) {
      setEstimatedKm(null);
      return;
    }

    const fetchDistance = async () => {
      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${fromCoords.lng},${fromCoords.lat};${toCoords.lng},${toCoords.lat}?overview=false`
        );
        if (!res.ok) throw new Error('OSRM routing query failed');
        const data = await res.json();
        if (data.routes && data.routes[0]) {
          const distanceMeters = data.routes[0].distance;
          const distanceKm = Number((distanceMeters / 1000).toFixed(2));
          setEstimatedKm(distanceKm);
          
          // Auto-fill arrival KM
          const baseKm = departureKm ? Number(departureKm) : 0;
          setArrivalKm(Number((baseKm + distanceKm).toFixed(2)));
        }
      } catch (error) {
        console.error('Error fetching distance from OSRM:', error);
      }
    };

    fetchDistance();
  }, [fromCoords, toCoords]);

  // Update arrival KM when departure KM changes and estimation is present
  useEffect(() => {
    if (estimatedKm !== null) {
      const baseKm = departureKm ? Number(departureKm) : 0;
      setArrivalKm(Number((baseKm + estimatedKm).toFixed(2)));
    }
  }, [departureKm, estimatedKm]);

  const geocodeTextSilently = async (text, type) => {
    if (!text || text.trim().length < 3) return;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=1&addressdetails=1&accept-language=pt-br`,
        {
          headers: {
            'User-Agent': 'SEAPAC-Transportes-App/1.0'
          }
        }
      );
      if (!res.ok) throw new Error('Silently geocoding text failed');
      const data = await res.json();
      if (data && data[0]) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        if (type === 'from') setFromCoords({ lat, lng });
        if (type === 'to') setToCoords({ lat, lng });
      }
    } catch (error) {
      console.error('Silent text geocoding error:', error);
    }
  };

  const handleGetLocation = (target) => {
    if (!navigator.geolocation) {
      alert('Geolocalização não é suportada pelo seu navegador.');
      return;
    }

    setLoadingLoc(target);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2&accept-language=pt-br`,
            {
              headers: {
                'User-Agent': 'SEAPAC-Transportes-App/1.0'
              }
            }
          );
          if (!response.ok) throw new Error('Geocoding query failed');
          const data = await response.json();
          if (data && data.address) {
            const addr = data.address;
            const parts = [];

            if (addr.road) {
              parts.push(addr.road);
            } else if (addr.suburb) {
              parts.push(addr.suburb);
            } else if (addr.neighbourhood) {
              parts.push(addr.neighbourhood);
            }

            const city = addr.city || addr.town || addr.village || addr.municipality || addr.county;
            if (city) {
              parts.push(city);
            }

            let stateAbbr = '';
            if (addr.state) {
              const s = addr.state.toLowerCase();
              if (s.includes('rio grande do norte')) stateAbbr = 'RN';
              else if (s.includes('paraíba')) stateAbbr = 'PB';
              else if (s.includes('ceará')) stateAbbr = 'CE';
              else if (s.includes('pernambuco')) stateAbbr = 'PE';
              else stateAbbr = addr.state.slice(0, 2).toUpperCase();
            }

            const shortAddr = parts.join(', ') + (stateAbbr ? `/${stateAbbr}` : '');
            const finalVal = shortAddr || data.name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

            if (target === 'from') {
              setRouteFrom(finalVal);
              setFromCoords({ lat: latitude, lng: longitude });
            }
            if (target === 'to') {
              setRouteTo(finalVal);
              setToCoords({ lat: latitude, lng: longitude });
            }
          } else {
            const fallback = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
            if (target === 'from') {
              setRouteFrom(fallback);
              setFromCoords({ lat: latitude, lng: longitude });
            }
            if (target === 'to') {
              setRouteTo(fallback);
              setToCoords({ lat: latitude, lng: longitude });
            }
          }
        } catch (err) {
          console.error('Error fetching address:', err);
          const fallback = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
          if (target === 'from') {
            setRouteFrom(fallback);
            setFromCoords({ lat: latitude, lng: longitude });
          }
          if (target === 'to') {
            setRouteTo(fallback);
            setToCoords({ lat: latitude, lng: longitude });
          }
        } finally {
          setLoadingLoc(null);
        }
      },
      (error) => {
        console.error('GPS error:', error);
        alert('Não foi possível obter a sua localização atual via GPS.');
        setLoadingLoc(null);
      },
      { timeout: 8000 }
    );
  };

  const handleOpenMapPicker = (target) => {
    setMapTarget(target);
    setIsMapOpen(true);
  };

  const handleMapConfirm = (resolvedAddress, lat, lng) => {
    if (mapTarget === 'from') {
      setRouteFrom(resolvedAddress);
      setFromCoords({ lat, lng });
    }
    if (mapTarget === 'to') {
      setRouteTo(resolvedAddress);
      setToCoords({ lat, lng });
    }
    setIsMapOpen(false);
    setMapTarget(null);
  };

  // Auxiliary function to find the last trip and highest arrival/departure KM for a specific vehicle
  const getVehicleAutoFillData = (vId) => {
    if (!vId) return { km: '', routeFrom: '' };
    const vehicleTrips = Array.isArray(trips) ? trips.filter(t => String(t.vehicleId) === String(vId)) : [];

    let maxKm = 0;
    vehicleTrips.forEach(t => {
      if (t.arrivalKm && Number(t.arrivalKm) > maxKm) maxKm = Number(t.arrivalKm);
      if (t.departureKm && Number(t.departureKm) > maxKm) maxKm = Number(t.departureKm);
    });

    if (maxKm === 0) {
      const vObj = vehicles.find(v => String(v.id) === String(vId));
      if (vObj && vObj.lastOilChangeKm && Number(vObj.lastOilChangeKm) > 0) {
        maxKm = Number(vObj.lastOilChangeKm);
      }
    }

    let lastRoute = '';
    if (vehicleTrips.length > 0) {
      const sorted = [...vehicleTrips].sort((a, b) => {
        const dateDiff = new Date(b.date) - new Date(a.date);
        if (dateDiff !== 0) return dateDiff;
        return (b.departureTime || '').localeCompare(a.departureTime || '');
      });
      lastRoute = sorted[0].routeTo || '';
    } else if (lastTrip && String(lastTrip.vehicleId) === String(vId)) {
      lastRoute = lastTrip.routeTo || '';
    }

    return {
      km: maxKm > 0 ? String(maxKm) : '',
      routeFrom: lastRoute
    };
  };

  const handleSelectVehicle = (vId) => {
    setSelectedVehicleId(vId);
    if (!trip) {
      const { km: autoKm, routeFrom: autoRouteFrom } = getVehicleAutoFillData(vId);
      if (autoKm) setDepartureKm(autoKm);
      if (autoRouteFrom) {
        setRouteFrom(autoRouteFrom);
        geocodeTextSilently(autoRouteFrom, 'from');
      }
    }
  };

  // Initialize form fields when editing or opening
  useEffect(() => {
    if (trip) {
      setDate(trip.date ?? '');
      setDriver(trip.driver ?? (currentUser ? currentUser.name : ''));
      setRouteFrom(trip.routeFrom ?? '');
      setRouteTo(trip.routeTo ?? '');
      setDepartureTime(trip.departureTime ?? '');
      setDepartureKm((trip.departureKm !== null && trip.departureKm !== undefined) ? trip.departureKm : '');
      setArrivalTime(trip.arrivalTime ?? '');
      setArrivalKm((trip.arrivalKm !== null && trip.arrivalKm !== undefined) ? trip.arrivalKm : '');
      setIsPartial(!!trip.isPartial);

      setSelectedVehicleId(trip.vehicleId ?? '');

      if (trip.refuelKm || trip.refuelLiters || trip.fuelType) {
        setHasRefuel(true);
        setRefuelKm((trip.refuelKm !== null && trip.refuelKm !== undefined) ? trip.refuelKm : '');
        setRefuelLiters((trip.refuelLiters !== null && trip.refuelLiters !== undefined) ? trip.refuelLiters : '');
        setFuelType(trip.fuelType ?? '');
        setGasStationId(trip.gasStationId ?? '');
      } else {
        setHasRefuel(false);
        setRefuelKm('');
        setRefuelLiters('');
        setFuelType('');
        setGasStationId('');
      }
    } else {
      // Set defaults for new trip
      const today = new Date().toISOString().split('T')[0];
      setDate(today);
      setDriver(currentUser ? currentUser.name : (lastTrip ? lastTrip.driver : ''));

      const targetVId = activeVehicleId || (vehicles.length > 0 ? vehicles[0].id : '');
      setSelectedVehicleId(targetVId);

      const { km: autoKm, routeFrom: autoRouteFrom } = getVehicleAutoFillData(targetVId);
      setDepartureKm(autoKm);
      setRouteFrom(autoRouteFrom);
      setRouteTo('');
      setDepartureTime('');
      setArrivalTime('');
      setArrivalKm('');
      setIsPartial(false);

      if (autoRouteFrom) {
        geocodeTextSilently(autoRouteFrom, 'from');
      }
      setFromCoords(null);
      setToCoords(null);
      setEstimatedKm(null);
      setShowQuickVehicle(false);
      setNewVName('');
      setNewVPlate('');
      setNewVInstitution('');
      setHasRefuel(false);
      setRefuelKm('');
      setRefuelLiters('');
      setFuelType('');
      setGasStationId('');
      setNewVehicleObs('');
    }
    setError('');
    setIsSubmitting(false);
  }, [trip, lastTrip, isOpen, activeVehicleId, currentUser, trips]);

  const handleSaveShortcutObs = async () => {
    if (!newVehicleObs.trim() || !selectedVehicleId) return;
    const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);
    if (selectedVehicle && onUpdateVehicle) {
      try {
        const updatedObsJson = addObservationToVehicle(selectedVehicle, newVehicleObs, currentUser?.name);
        await onUpdateVehicle({
          ...selectedVehicle,
          obs: updatedObsJson
        });
        setNewVehicleObs('');
      } catch (err) {
        console.error('Erro ao salvar observação no atalho:', err);
        alert('Erro ao salvar a observação no veículo.');
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');

    const effectiveDriver = driver || (currentUser ? currentUser.name : '');

    if (!selectedVehicleId) {
      setError('Por favor, selecione ou cadastre o veículo utilizado.');
      return;
    }

    // Se o usuário digitou uma nova observação para o veículo no atalho do formulário
    const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);
    if (newVehicleObs.trim() && selectedVehicle && onUpdateVehicle) {
      try {
        const updatedObsJson = addObservationToVehicle(selectedVehicle, newVehicleObs, currentUser?.name);
        await onUpdateVehicle({
          ...selectedVehicle,
          obs: updatedObsJson
        });
        setNewVehicleObs('');
      } catch (err) {
        console.error('Erro ao salvar observação no atalho:', err);
      }
    }

    // Validations (allowing 0 as a valid KM value)
    let clientHasMissingFields = false;
    if (isPartial) {
      clientHasMissingFields = 
        !date || 
        !effectiveDriver || 
        !routeFrom || 
        !departureTime || 
        departureKm === undefined || departureKm === null || departureKm === '';
    } else {
      clientHasMissingFields = 
        !date || 
        !effectiveDriver || 
        !routeFrom || 
        !routeTo || 
        !departureTime || 
        !arrivalTime ||
        departureKm === undefined || departureKm === null || departureKm === '' ||
        arrivalKm === undefined || arrivalKm === null || arrivalKm === '';
    }

    if (clientHasMissingFields) {
      setError('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    const depKm = Number(Number(departureKm).toFixed(2));
    const arrKm = (arrivalKm !== undefined && arrivalKm !== null && arrivalKm !== '') ? Number(Number(arrivalKm).toFixed(2)) : null;

    if (!isPartial && arrKm !== null && depKm > arrKm) {
      setError('O KM de Chegada deve ser maior ou igual ao KM de Saída.');
      return;
    }

    if (!isPartial && arrKm !== null && (arrKm - depKm > 1500)) {
      setError(`A quilometragem rodada da viagem (+${(arrKm - depKm).toFixed(2)} km) é excessiva. Por favor, verifique se digitou o hodômetro de chegada ou saída corretamente (sem esquecer vírgula/ponto).`);
      return;
    }

    if (hasRefuel) {
      if (!refuelKm || !refuelLiters || !fuelType) {
        setError('Preencha todas as informações de abastecimento ou desmarque a opção.');
        return;
      }
      const refKm = Number(refuelKm);
      if (refKm < depKm || (arrKm !== null && refKm > arrKm)) {
        setError('O KM de Abastecimento deve estar entre o KM de Saída e o KM de Chegada.');
        return;
      }
    }

    const km_rodados = (!isPartial && arrKm !== null && arrKm >= depKm)
      ? Number((arrKm - depKm).toFixed(2))
      : 0;

    const payload = {
      vehicleId: selectedVehicleId,
      date,
      driver: effectiveDriver,
      routeFrom,
      routeTo: isPartial ? (routeTo || '') : routeTo,
      departureTime,
      departureKm: depKm,
      arrivalTime: isPartial ? (arrivalTime || '') : arrivalTime,
      arrivalKm: arrKm,
      km_rodados,
      refuelKm: hasRefuel ? Number(Number(refuelKm).toFixed(2)) : null,
      refuelLiters: hasRefuel ? Number(Number(refuelLiters).toFixed(2)) : null,
      fuelType: hasRefuel ? fuelType : '',
      gasStationId: hasRefuel && gasStationId ? gasStationId : null,
      gasStationName: hasRefuel && gasStationId
        ? (gasStations.find((s) => s.id === gasStationId)?.name || trip?.gasStationName || null)
        : null,
      fuelUnitPrice: hasRefuel ? fuelUnitPrice : null,
      fuelCost: hasRefuel ? fuelCost : null,
      updateStationPrice: hasRefuel && priceChangedFromStation,
      isPartial: isPartial
    };

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content glass">
        <div className="modal-header">
          <h2>{trip ? 'Editar Registro de Viagem' : 'Registrar Nova Viagem'}</h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.85rem', fontWeight: 600 }}>
                {error}
              </div>
            )}

            <div className="form-grid two-cols">
              {/* Vehicle Selection & Quick Add */}
              <div className="form-group" style={{ gridColumn: '1 / -1', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontWeight: 600 }}>Veículo Utilizado *</label>
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                    onClick={() => setShowQuickVehicle(!showQuickVehicle)}
                  >
                    {showQuickVehicle ? 'Cancelar Cadastro' : '➕ Cadastrar Novo Veículo'}
                  </button>
                </div>
                
                {!showQuickVehicle ? (
                  <>
                    <select 
                      className="form-control" 
                      value={selectedVehicleId} 
                      onChange={(e) => handleSelectVehicle(e.target.value)}
                      required
                      style={
                        selectedVehicleId && parseVehicleObservations(vehicles.find(v => v.id === selectedVehicleId)?.obs).length > 0
                          ? { backgroundColor: '#fffbeb', borderColor: '#fde68a', color: '#b45309', fontWeight: 700 }
                          : {}
                      }
                    >
                      <option value="">Selecione o veículo...</option>
                      {vehicles.map(v => {
                        const obsCount = parseVehicleObservations(v.obs).length;
                        return (
                          <option key={v.id} value={v.id}>
                            {obsCount > 0 ? `⚠️ (${obsCount} aviso${obsCount > 1 ? 's' : ''}) ` : ''}
                            {v.name} ({v.plate}) - {v.institution}
                          </option>
                        );
                      })}
                    </select>

                    {/* Destaque em Amarelo para Observações do Veículo Selecionado */}
                    {(() => {
                      const selectedV = vehicles.find(v => v.id === selectedVehicleId);
                      const obsList = parseVehicleObservations(selectedV?.obs);
                      if (obsList.length === 0) return null;
                      return (
                        <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.6rem 0.8rem', marginTop: '0.5rem', color: '#92400e', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                            <AlertTriangle size={16} style={{ color: '#b45309', flexShrink: 0 }} />
                            <span>
                              Este veículo possui {obsList.length} observação(ões): <span style={{ fontWeight: 400, fontStyle: 'italic' }}>"{obsList[0].text}"</span>
                            </span>
                          </div>
                          {onOpenVehicleObsModal && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', height: '24px', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', whiteSpace: 'nowrap' }}
                              onClick={() => onOpenVehicleObsModal(selectedV)}
                            >
                              <Eye size={12} /> Ver Observações
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* Atalho para cadastrar nova observação no veículo */}
                    {selectedVehicleId && (
                      <div style={{ marginTop: '0.6rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'hsl(var(--muted-foreground))' }}>
                          📝 Atalho: Adicionar Aviso/Observação ao Veículo (Salvo na Frota)
                        </label>
                        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem' }}>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="Ex: Trocar óleo aos 130.000km, retrovisor solto..."
                            style={{ fontSize: '0.8rem', height: '34px', flex: 1 }}
                            value={newVehicleObs}
                            onChange={(e) => setNewVehicleObs(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveShortcutObs();
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '0.3rem 0.75rem', fontSize: '0.75rem', height: '34px', display: 'flex', alignItems: 'center', gap: '0.3rem', whiteSpace: 'nowrap' }}
                            onClick={handleSaveShortcutObs}
                            disabled={!newVehicleObs.trim()}
                          >
                            <Plus size={14} /> Cadastrar Aviso
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: 'hsl(var(--muted))', padding: '0.75rem', borderRadius: '8px', border: '1px solid hsl(var(--border))', marginTop: '0.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="Ex: FIAT Mobi" 
                      style={{ flex: 1, minWidth: '120px', height: '36px' }}
                      value={newVName}
                      onChange={(e) => setNewVName(e.target.value)}
                    />
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="Placa (ex: ABC1D23)" 
                      style={{ flex: 1, minWidth: '100px', height: '36px' }}
                      value={newVPlate}
                      onChange={(e) => setNewVPlate(e.target.value)}
                    />
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="Instituição (ex: SEAPAC)" 
                      style={{ flex: 1, minWidth: '120px', height: '36px' }}
                      value={newVInstitution}
                      onChange={(e) => setNewVInstitution(e.target.value)}
                    />
                    <button 
                      type="button" 
                      className="btn btn-primary"
                      style={{ padding: '0.4rem 0.8rem', height: '36px' }}
                      onClick={handleQuickAddVehicle}
                    >
                      Cadastrar
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Data *</label>
                <input
                  type="date"
                  className="form-control"
                  value={date ?? ''}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Condutor *</label>
                <input
                  type="text"
                  className="form-control"
                  value={(driver || (currentUser ? currentUser.name : '')) ?? ''}
                  onChange={(e) => setDriver(e.target.value)}
                  placeholder="Nome do condutor"
                  required
                  readOnly={!!(currentUser && currentUser.name)}
                  style={currentUser && currentUser.name ? { backgroundColor: 'hsl(var(--muted))', cursor: 'not-allowed', fontWeight: 600 } : {}}
                />
                {currentUser && currentUser.name && (
                  <span style={{ fontSize: '0.7rem', color: 'hsl(var(--muted-foreground))' }}>
                    Preenchido automaticamente com seu usuário logado
                  </span>
                )}
              </div>

              {/* Opção de Cadastro Parcial */}
              <div className="form-group" style={{ gridColumn: '1 / -1', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', margin: '0.25rem 0 0.75rem 0', backgroundColor: 'rgba(239, 71, 111, 0.05)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(239, 71, 111, 0.2)' }}>
                <input
                  type="checkbox"
                  id="isPartial"
                  checked={isPartial}
                  onChange={(e) => setIsPartial(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label htmlFor="isPartial" style={{ cursor: 'pointer', textTransform: 'none', fontSize: '0.85rem', color: 'hsl(var(--foreground))', fontWeight: 700 }}>
                  Salvar como Cadastro Parcial (Viagem em andamento / pendente)
                </label>
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Origem (De) *</label>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                      onClick={() => handleGetLocation('from')}
                      disabled={loadingLoc === 'from'}
                    >
                      {loadingLoc === 'from' ? <Loader2 size={10} style={{ animation: 'spin 1s infinite linear' }} /> : '📍 Atual'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                      onClick={() => handleOpenMapPicker('from')}
                    >
                      🗺️ Mapa
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ex: Candelária, Natal/RN"
                  value={routeFrom ?? ''}
                  onChange={(e) => {
                    setRouteFrom(e.target.value);
                    setFromCoords(null);
                  }}
                  onBlur={(e) => geocodeTextSilently(e.target.value, 'from')}
                  required
                />
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Destino (Para) {isPartial ? '' : '*'}</label>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                      onClick={() => handleGetLocation('to')}
                      disabled={loadingLoc === 'to'}
                    >
                      {loadingLoc === 'to' ? <Loader2 size={10} style={{ animation: 'spin 1s infinite linear' }} /> : '📍 Atual'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                      onClick={() => handleOpenMapPicker('to')}
                    >
                      🗺️ Mapa
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ex: Centro, Caicó/RN"
                  value={routeTo ?? ''}
                  onChange={(e) => {
                    setRouteTo(e.target.value);
                    setToCoords(null);
                  }}
                  onBlur={(e) => geocodeTextSilently(e.target.value, 'to')}
                  required={!isPartial}
                />
              </div>

              <div className="form-group">
                <label>Horário Saída *</label>
                <input
                  type="time"
                  className="form-control"
                  value={departureTime ?? ''}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>KM Saída *</label>
                <input
                  type="number"
                  step="any"
                  className="form-control"
                  placeholder="Ex: 125400"
                  value={departureKm ?? ''}
                  onChange={(e) => setDepartureKm(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Horário Chegada {isPartial ? '' : '*'}</label>
                <input
                  type="time"
                  className="form-control"
                  value={arrivalTime ?? ''}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  required={!isPartial}
                />
              </div>

              <div className="form-group">
                <label>KM Final {isPartial ? '' : '*'}</label>
                <input
                  type="number"
                  step="any"
                  className="form-control"
                  placeholder="Ex: 125680"
                  value={arrivalKm ?? ''}
                  onChange={(e) => setArrivalKm(e.target.value)}
                  required={!isPartial}
                />
                {estimatedKm !== null && (
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--primary))', fontWeight: 700, marginTop: '0.2rem' }}>
                    Distância estimada: +{estimatedKm} km. KM Final sugerido: {departureKm ? Number(departureKm) + estimatedKm : '-'}
                  </span>
                )}
              </div>

              {/* Refueling Toggle */}
              <div className="form-group" style={{ gridColumn: '1 / -1', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <input
                  type="checkbox"
                  id="hasRefuel"
                  checked={hasRefuel}
                  onChange={(e) => setHasRefuel(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label htmlFor="hasRefuel" style={{ cursor: 'pointer', textTransform: 'none', fontSize: '0.85rem', color: 'hsl(var(--foreground))' }}>
                  Houve Abastecimento durante a viagem
                </label>
              </div>

              {/* Refueling fields */}
              {hasRefuel && (
                <>
                  <div className="section-subtitle-form">Dados do Abastecimento</div>

                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="gasStationId">Posto de Combustível</label>
                    <select
                      id="gasStationId"
                      className="form-control"
                      value={gasStationId}
                      onChange={(e) => {
                        setGasStationId(e.target.value);
                        setRevealedAgreementStationId(null);
                        setCopiedAgreementStationId(null);
                      }}
                    >
                      <option value="">Selecione o posto...</option>
                      {gasStationId && !gasStations.some((s) => s.id === gasStationId) && (
                        <option value={gasStationId}>{trip?.gasStationName || 'Posto removido'}</option>
                      )}
                      {gasStations.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}{s.location ? ` — ${s.location}` : ''}{s.agreementNumber ? ' (Convênio)' : ''}
                        </option>
                      ))}
                    </select>
                    {selectedStation?.agreementNumber && (() => {
                      const isAgreementVisible = revealedAgreementStationId === selectedStation.id;
                      const isAgreementCopied = copiedAgreementStationId === selectedStation.id;
                      return (
                        <div className="station-agreement-notice">
                          <div className="station-agreement-notice-top">
                            <span className="station-agreement-notice-text">
                              <Handshake size={14} />
                              A empresa possui convênio com este posto.
                            </span>
                            <button
                              type="button"
                              className="station-agreement-btn"
                              aria-expanded={isAgreementVisible}
                              onClick={() => setRevealedAgreementStationId((curr) => (curr === selectedStation.id ? null : selectedStation.id))}
                            >
                              {isAgreementVisible ? <><EyeOff size={12} /> Ocultar nº</> : <><Eye size={12} /> Consultar nº</>}
                            </button>
                          </div>
                          {isAgreementVisible && (
                            <div className="station-agreement-box">
                              <span>
                                Nº do convênio: <strong className="station-agreement-code">{selectedStation.agreementNumber}</strong>
                              </span>
                              <button
                                type="button"
                                className="station-agreement-copy"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(selectedStation.agreementNumber);
                                    setCopiedAgreementStationId(selectedStation.id);
                                    setTimeout(() => setCopiedAgreementStationId((curr) => (curr === selectedStation.id ? null : curr)), 1800);
                                  } catch (err) {
                                    console.error('Erro ao copiar número do convênio:', err);
                                  }
                                }}
                                title="Copiar número do convênio"
                              >
                                {isAgreementCopied ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar</>}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {gasStations.length === 0 && (
                      <small style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.75rem' }}>
                        Nenhum posto cadastrado. Peça a um administrador para cadastrar.
                      </small>
                    )}
                  </div>

                  {gasStationId && (
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                      <label htmlFor="fuelUnitPrice">
                        Valor por Litro {fuelType === 'A' ? '(Álcool)' : '(Gasolina)'} — R$
                      </label>
                      <input
                        id="fuelUnitPrice"
                        type="number"
                        step="0.001"
                        min="0"
                        className="form-control"
                        placeholder="Ex: 6.290"
                        value={unitPriceInput}
                        onChange={(e) => setUnitPriceInput(e.target.value)}
                      />
                      {priceChangedFromStation ? (
                        <small style={{ color: '#b45309', fontSize: '0.75rem', fontWeight: 600 }}>
                          O valor cadastrado no posto ({stationPrice ? formatBRL(stationPrice) : 'não informado'}) será atualizado para {formatBRL(fuelUnitPrice)} ao salvar a viagem.
                        </small>
                      ) : (
                        <small style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.75rem' }}>
                          Valor cadastrado no posto. Altere se o preço mudou — o posto será atualizado ao salvar.
                        </small>
                      )}
                    </div>
                  )}

                  <div className="form-group">
                    <label>KM Abastecimento *</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control"
                      placeholder="Ex: 125550"
                      value={refuelKm ?? ''}
                      onChange={(e) => setRefuelKm(e.target.value)}
                      required={hasRefuel}
                    />
                  </div>

                  <div className="form-group">
                    <label>Quantidade Litros *</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      placeholder="Ex: 35.5"
                      value={refuelLiters ?? ''}
                      onChange={(e) => setRefuelLiters(e.target.value)}
                      required={hasRefuel}
                    />
                  </div>

                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label>Combustível *</label>
                    <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.25rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'none', color: 'inherit', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="fuelType"
                          value="G"
                          checked={fuelType === 'G'}
                          onChange={() => setFuelType('G')}
                          style={{ width: '16px', height: '16px' }}
                          required={hasRefuel}
                        /> Gasoline
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'none', color: 'inherit', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="fuelType"
                          value="A"
                          checked={fuelType === 'A'}
                          onChange={() => setFuelType('A')}
                          style={{ width: '16px', height: '16px' }}
                        /> Álcool
                      </label>
                    </div>
                  </div>

                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor="fuelCost">Preço do Combustível (calculado)</label>
                    <input
                      id="fuelCost"
                      type="text"
                      className="form-control"
                      readOnly
                      style={{ fontWeight: 700, backgroundColor: 'hsl(var(--muted))', cursor: 'default' }}
                      value={fuelCost !== null ? formatBRL(fuelCost) : ''}
                      placeholder="Selecione o posto, o combustível e os litros"
                    />
                    {fuelCost !== null && (
                      <small style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.75rem' }}>
                        {Number(refuelLiters)} L × {formatBRL(fuelUnitPrice)}/L ({fuelType === 'A' ? 'Álcool' : 'Gasolina'})
                      </small>
                    )}
                  </div>
                </>
              )}

            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Loader2 size={14} style={{ animation: 'spin 1s infinite linear' }} /> Salvando...
                </span>
              ) : (
                typeof window !== 'undefined' && !navigator.onLine ? 'Salvar Viagem (Offline)' : 'Salvar Viagem'
              )}
            </button>
          </div>
        </form>
      </div>

      <MapPickerModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        onConfirm={handleMapConfirm}
        title={mapTarget === 'from' ? "Selecionar Ponto de Partida" : "Selecionar Ponto de Chegada"}
      />
    </div>
  );
}
