'use client';

import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Edit3, Fuel, MapPin, Handshake, Eye, EyeOff, Copy, Check } from 'lucide-react';

const emptyForm = { name: '', location: '', gasolinePrice: '', ethanolPrice: '', agreementNumber: '' };

const stationToForm = (s) => ({
  name: s?.name || '',
  location: s?.location || '',
  gasolinePrice: s?.gasolinePrice > 0 ? String(s.gasolinePrice) : '',
  ethanolPrice: s?.ethanolPrice > 0 ? String(s.ethanolPrice) : '',
  agreementNumber: s?.agreementNumber || '',
});

const formatBRL = (v) =>
  Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 3 });

function GasStationModalContent({ onClose, initialMode = 'list', initialStation = null, onChanged }) {
  const isDirectMode = initialMode === 'create' || initialMode === 'edit';
  const [stations, setStations] = useState([]);
  const [form, setForm] = useState(() => (initialMode === 'edit' && initialStation ? stationToForm(initialStation) : emptyForm));
  const [editingId, setEditingId] = useState(() => (initialMode === 'edit' && initialStation ? initialStation.id : null));
  const [showForm, setShowForm] = useState(() => isDirectMode);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => !isDirectMode);
  const [saving, setSaving] = useState(false);
  const [revealedId, setRevealedId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    if (isDirectMode) return;
    let cancelled = false;
    fetch('/api/gas-stations', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled) setStations(Array.isArray(data) ? data : []);
      })
      .catch((err) => console.error('Erro ao carregar postos:', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isDirectMode]);

  const handleCopyAgreement = async (stationId, number) => {
    try {
      await navigator.clipboard.writeText(number);
      setCopiedId(stationId);
      setTimeout(() => setCopiedId((curr) => (curr === stationId ? null : curr)), 1800);
    } catch (err) {
      console.error('Erro ao copiar número do convênio:', err);
    }
  };

  const handleChange = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const startCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setShowForm(true);
  };

  const startEdit = (station) => {
    setEditingId(station.id);
    setForm(stationToForm(station));
    setError('');
    setShowForm(true);
  };

  const cancelForm = () => {
    if (isDirectMode) {
      onClose();
      return;
    }
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Informe o nome do posto.');
    if (!form.location.trim()) return setError('Informe a localização do posto.');

    const parsePrice = (v) => {
      const str = String(v ?? '').trim();
      if (!str) return 0;
      return parseFloat(str.replace(',', '.'));
    };
    const gasolinePrice = parsePrice(form.gasolinePrice);
    const ethanolPrice = parsePrice(form.ethanolPrice);
    if (isNaN(gasolinePrice) || gasolinePrice < 0) return setError('Preço da gasolina inválido.');
    if (isNaN(ethanolPrice) || ethanolPrice < 0) return setError('Preço do álcool inválido.');

    setSaving(true);
    try {
      const isEditing = Boolean(editingId);
      const res = await fetch('/api/gas-stations', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEditing ? { id: editingId } : {}),
          name: form.name.trim(),
          location: form.location.trim(),
          gasolinePrice,
          ethanolPrice,
          agreementNumber: form.agreementNumber.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (isEditing ? 'Erro ao alterar posto.' : 'Erro ao cadastrar posto.'));

      onChanged?.();

      if (isDirectMode) {
        onClose();
        return;
      }

      setStations((prev) => {
        const next = isEditing ? prev.map((item) => (item.id === data.id ? data : item)) : [...prev, data];
        return next.sort((a, b) => a.name.localeCompare(b.name));
      });
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s) => {
    if (!confirm(`Tem certeza que deseja remover o posto ${s.name}?`)) return;
    try {
      const res = await fetch(`/api/gas-stations?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      if (res.ok) {
        setStations((prev) => prev.filter((x) => x.id !== s.id));
        if (editingId === s.id) {
          setEditingId(null);
          setForm(emptyForm);
          setShowForm(false);
        }
        onChanged?.();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const labelStyle = { fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem', display: 'block' };
  const modalTitle = isDirectMode
    ? editingId
      ? 'Alterar Posto'
      : 'Cadastrar Posto'
    : 'Postos de Combustível';

  return (
    <div className="modal-overlay">
      <div className="modal-content small glass">
        <div className="modal-header">
          <h2>{modalTitle}</h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.85rem' }}>
              {error}
            </div>
          )}

          {!showForm ? (
            <button id="btn-new-gas-station" className="btn btn-primary" style={{ width: '100%', marginBottom: '1.25rem' }} onClick={startCreate}>
              <Plus size={16} /> Cadastrar Posto
            </button>
          ) : (
            <form
              onSubmit={handleSubmit}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                marginBottom: isDirectMode ? 0 : '1.25rem',
                padding: '1rem',
                backgroundColor: 'hsl(var(--muted))',
                borderRadius: '10px',
              }}
            >
              {!isDirectMode && (
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                  {editingId ? 'Editando posto' : 'Novo posto'}
                </div>
              )}
              <div>
                <label style={labelStyle} htmlFor="gs-name">Nome do Posto</label>
                <input id="gs-name" type="text" className="form-control" placeholder="Ex: Posto Ipiranga Centro" value={form.name} onChange={handleChange('name')} required />
              </div>
              <div>
                <label style={labelStyle} htmlFor="gs-location">Localização</label>
                <input id="gs-location" type="text" className="form-control" placeholder="Endereço / cidade" value={form.location} onChange={handleChange('location')} required />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle} htmlFor="gs-gasoline">Preço Gasolina (R$)</label>
                  <input id="gs-gasoline" type="number" step="0.001" min="0" inputMode="decimal" className="form-control" placeholder="0,000" value={form.gasolinePrice} onChange={handleChange('gasolinePrice')} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle} htmlFor="gs-ethanol">Preço Álcool (R$)</label>
                  <input id="gs-ethanol" type="number" step="0.001" min="0" inputMode="decimal" className="form-control" placeholder="0,000" value={form.ethanolPrice} onChange={handleChange('ethanolPrice')} />
                </div>
              </div>
              <div>
                <label style={labelStyle} htmlFor="gs-agreement">
                  Número do Convênio <span style={{ fontWeight: 400, color: 'hsl(var(--muted-foreground))' }}>(opcional)</span>
                </label>
                <input
                  id="gs-agreement"
                  type="text"
                  className="form-control"
                  placeholder="Ex: 123456"
                  value={form.agreementNumber}
                  onChange={handleChange('agreementNumber')}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={cancelForm}>
                  Cancelar
                </button>
                <button id="btn-save-gas-station" type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Salvar'}
                </button>
              </div>
            </form>
          )}

          {!isDirectMode && (
            <>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'hsl(var(--muted-foreground))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Postos Cadastrados ({stations.length})
              </span>

              <div className="items-manager-list" style={{ marginTop: '0.5rem' }}>
                {loading ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem', fontSize: '0.85rem', color: 'hsl(var(--muted-foreground))' }}>Carregando...</div>
                ) : stations.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem', fontSize: '0.85rem', color: 'hsl(var(--muted-foreground))' }}>
                    Nenhum posto cadastrado.
                  </div>
                ) : (
                  stations.map((s) => {
                    const isRevealed = revealedId === s.id;
                    return (
                      <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '0.6rem 0.75rem', backgroundColor: 'hsl(var(--muted))', borderRadius: '8px', marginBottom: '0.35rem', gap: '0.5rem' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                            <Fuel size={14} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} /> {s.name}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', color: 'hsl(var(--muted-foreground))', marginTop: '0.15rem' }}>
                            <MapPin size={12} /> {s.location || '—'}
                          </div>
                          <div style={{ fontSize: '0.78rem', marginTop: '0.25rem' }}>
                            Gasolina: <strong>{s.gasolinePrice > 0 ? formatBRL(s.gasolinePrice) : '—'}</strong> · Álcool: <strong>{s.ethanolPrice > 0 ? formatBRL(s.ethanolPrice) : '—'}</strong>
                          </div>
                          {s.agreementNumber && (
                            <div style={{ marginTop: '0.4rem' }}>
                              <div className="station-agreement-row">
                                <span className="station-agreement-badge">
                                  <Handshake size={11} /> A empresa tem convênio com este posto
                                </span>
                                <button
                                  type="button"
                                  className="station-agreement-btn"
                                  aria-expanded={isRevealed}
                                  onClick={() => setRevealedId((curr) => (curr === s.id ? null : s.id))}
                                >
                                  {isRevealed ? <><EyeOff size={11} /> Ocultar</> : <><Eye size={11} /> Consultar nº</>}
                                </button>
                              </div>
                              {isRevealed && (
                                <div className="station-agreement-box" style={{ marginTop: '0.35rem' }}>
                                  <span>
                                    Nº do convênio: <strong className="station-agreement-code">{s.agreementNumber}</strong>
                                  </span>
                                  <button
                                    type="button"
                                    className="station-agreement-copy"
                                    onClick={() => handleCopyAgreement(s.id, s.agreementNumber)}
                                    title="Copiar número do convênio"
                                  >
                                    {copiedId === s.id ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar</>}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '0.2rem', flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-icon"
                            style={{ padding: '0.25rem', border: 'none', background: 'transparent' }}
                            title={`Alterar ${s.name}`}
                            onClick={() => startEdit(s)}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-icon"
                            style={{ color: '#ef4444', padding: '0.25rem', border: 'none', background: 'transparent' }}
                            title={`Excluir ${s.name}`}
                            onClick={() => handleDelete(s)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function GasStationModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <GasStationModalContent {...props} />;
}
