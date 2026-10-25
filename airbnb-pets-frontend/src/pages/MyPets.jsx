import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Cake, Weight, AlertTriangle, Search, RefreshCw } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Modal, Skeleton, Textarea } from '../components/ui'
import { createPet, deletePet, getMyPets, updatePet } from '../services/pets.service'
import { SPECIES, SPECIES_FORM, SPECIES_MAP } from '../constants'
import { getErrorMessage, getFieldErrors, plural } from '../utils/format'

const EMPTY_FORM = { name: '', species: 'DOG', breed: '', ageYears: '', weightKg: '', specialNeeds: '' }

const validatePet = (f) => {
  const errors = {}
  const name = f.name.trim()
  if (!name) errors.name = 'El nombre es requerido'
  else if (name.length > 40) errors.name = 'Máximo 40 caracteres'
  if (f.ageYears !== '') {
    const age = Number(f.ageYears)
    if (!Number.isInteger(age) || age < 0) errors.ageYears = 'Ingresa una edad válida en años'
    else if (age > 40) errors.ageYears = 'La edad máxima es 40 años'
  }
  if (SPECIES_FORM[f.species].showWeight && f.weightKg !== '') {
    const w = Number(f.weightKg)
    if (Number.isNaN(w) || w <= 0) errors.weightKg = 'Ingresa un peso mayor a 0'
    else if (w > 150) errors.weightKg = 'El peso máximo es 150 kg'
  }
  return errors
}

const PetCard = ({ pet, onEdit, onDelete }) => {
  const species = SPECIES_MAP[pet.species]
  return (
    <Card className="group flex flex-col">
      <div className="flex items-start gap-4">
        <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-surface text-3xl">{species?.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold text-fg">{pet.name}</p>
          <p className="truncate text-sm text-muted">{species?.label}{pet.breed ? ` · ${pet.breed}` : ''}</p>
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" onClick={() => onEdit(pet)} aria-label={`Editar ${pet.name}`} title="Editar">
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="danger-ghost" size="icon" onClick={() => onDelete(pet)} aria-label={`Eliminar ${pet.name}`} title="Eliminar">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {(pet.ageYears != null || pet.weightKg != null) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {pet.ageYears != null && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs text-soft">
              <Cake className="h-3.5 w-3.5 text-muted" />{pet.ageYears === 0 ? 'Menos de 1 año' : plural(pet.ageYears, 'año')}
            </span>
          )}
          {pet.weightKg != null && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs text-soft">
              <Weight className="h-3.5 w-3.5 text-muted" />{pet.weightKg} kg
            </span>
          )}
        </div>
      )}

      {pet.specialNeeds && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-400" />{pet.specialNeeds}
        </p>
      )}
    </Card>
  )
}

const MyPets = () => {
  const toast = useToast()
  const [pets, setPets] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingPet, setEditingPet] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchPets = async () => {
    setLoading(true)
    setLoadError('')
    try {
      setPets(await getMyPets())
    } catch (err) {
      setLoadError(getErrorMessage(err, 'No pudimos cargar tus mascotas'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchPets() }, [])

  const openForm = (pet = null) => {
    setEditingPet(pet)
    setForm(pet ? {
      name: pet.name,
      species: pet.species,
      breed: pet.breed || '',
      ageYears: pet.ageYears ?? '',
      weightKg: pet.weightKg ?? '',
      specialNeeds: pet.specialNeeds || '',
    } : EMPTY_FORM)
    setErrors({})
    setSubmitted(false)
    setServerError('')
    setModalOpen(true)
  }

  const set = (field, value) => {
    const next = { ...form, [field]: value }
    // Al cambiar de especie se limpian los campos que dejan de aplicar
    if (field === 'species') {
      next.breed = ''
      if (!SPECIES_FORM[value].showWeight) next.weightKg = ''
    }
    setForm(next)
    setServerError('')
    if (submitted) setErrors(validatePet(next))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    const v = validatePet(form)
    setErrors(v)
    if (Object.keys(v).length) return

    const cfg = SPECIES_FORM[form.species]
    // null borra el valor en el backend (al editar)
    const payload = {
      name: form.name.trim(),
      species: form.species,
      breed: form.breed.trim() || null,
      ageYears: form.ageYears !== '' ? Number(form.ageYears) : null,
      weightKg: cfg.showWeight && form.weightKg !== '' ? Number(form.weightKg) : null,
      specialNeeds: form.specialNeeds.trim() || null,
    }

    setSaving(true)
    try {
      if (editingPet) {
        const updated = await updatePet(editingPet.id, payload)
        setPets(ps => ps.map(p => p.id === updated.id ? updated : p))
        toast.success(`${updated.name} se actualizó correctamente`)
      } else {
        const created = await createPet(payload)
        setPets(ps => [...ps, created])
        toast.success(`${created.name} ya forma parte de tus mascotas 🎉`)
      }
      setModalOpen(false)
    } catch (err) {
      setErrors(getFieldErrors(err))
      setServerError(getErrorMessage(err, 'No se pudo guardar la mascota'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deletePet(toDelete.id)
      setPets(ps => ps.filter(p => p.id !== toDelete.id))
      toast.success(`${toDelete.name} fue eliminada de tu lista`)
      setToDelete(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo eliminar la mascota'))
    } finally {
      setDeleting(false)
    }
  }

  const cfg = SPECIES_FORM[form.species]

  return (
    <AppLayout>
      <PageHeader
        title="Mis mascotas"
        description={loading ? 'Cargando...' : pets.length ? plural(pets.length, 'mascota registrada', 'mascotas registradas') : 'Registra a tus mascotas para poder reservar'}
        action={pets.length > 0 && <Button leftIcon={Plus} onClick={() => openForm()}>Agregar mascota</Button>}
      />

      {loadError ? (
        <Alert title="Algo salió mal">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={fetchPets}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-40" />)}</div>
      ) : pets.length === 0 ? (
        <EmptyState
          icon="🐾"
          title="Aún no tienes mascotas"
          description="Agrega a tu primera mascota con sus datos y necesidades para que los cuidadores sepan cómo atenderla."
          action={<Button leftIcon={Plus} onClick={() => openForm()}>Agregar mi primera mascota</Button>}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pets.map(pet => <PetCard key={pet.id} pet={pet} onEdit={openForm} onDelete={setToDelete} />)}
          </div>
          <Card className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-fg">¿Listo para viajar?</p>
              <p className="text-sm text-muted">Encuentra un cuidador para tus mascotas.</p>
            </div>
            <Button to="/caregivers" variant="outline" leftIcon={Search}>Buscar cuidadores</Button>
          </Card>
        </>
      )}

      {/* Formulario */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        closeDisabled={saving}
        title={editingPet ? `Editar a ${editingPet.name}` : 'Nueva mascota'}
        description={editingPet ? 'Actualiza la información de tu mascota.' : 'Los campos con * son obligatorios.'}
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" form="pet-form" fullWidth loading={saving}>
              {editingPet ? 'Guardar cambios' : 'Agregar mascota'}
            </Button>
          </>
        }
      >
        <form id="pet-form" onSubmit={handleSave} noValidate className="space-y-5">
          {serverError && <Alert>{serverError}</Alert>}

          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-soft">Tipo de mascota<span className="text-brand-400 ml-0.5">*</span></legend>
            <div className="grid grid-cols-5 gap-2">
              {SPECIES.map(s => {
                const selected = form.species === s.value
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => set('species', s.value)}
                    aria-pressed={selected}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs transition ${
                      selected ? 'border-brand-500 bg-brand-500/15 text-brand-200' : 'border-line bg-surface text-soft hover:border-line-strong'
                    }`}
                  >
                    <span className="text-xl">{s.emoji}</span>{s.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <Input
            label="Nombre"
            required
            value={form.name}
            onChange={e => set('name', e.target.value)}
            error={errors.name}
            placeholder="¿Cómo se llama?"
            maxLength={40}
          />

          <Input
            label={cfg.breedLabel}
            value={form.breed}
            onChange={e => set('breed', e.target.value)}
            error={errors.breed}
            placeholder={cfg.breedPlaceholder}
            maxLength={60}
          />

          <div className={`grid gap-4 ${cfg.showWeight ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Input
              label="Edad (años)"
              type="number"
              inputMode="numeric"
              min="0"
              max="40"
              step="1"
              value={form.ageYears}
              onChange={e => set('ageYears', e.target.value.replace(/[^\d]/g, ''))}
              error={errors.ageYears}
              placeholder="Ej. 3"
              hint="0 si tiene menos de un año"
            />
            {cfg.showWeight && (
              <Input
                label="Peso (kg)"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={form.weightKg}
                onChange={e => set('weightKg', e.target.value)}
                error={errors.weightKg}
                placeholder="Ej. 12.5"
              />
            )}
          </div>

          <Textarea
            label="Necesidades especiales"
            value={form.specialNeeds}
            onChange={e => set('specialNeeds', e.target.value)}
            error={errors.specialNeeds}
            placeholder="Medicamentos, alergias, dieta, comportamiento..."
            rows={3}
            maxLength={300}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`¿Eliminar a ${toDelete?.name}?`}
        description="Dejará de aparecer en tu lista y no podrás usarla en nuevas reservas. El historial de reservas se conserva."
        confirmLabel="Sí, eliminar"
      />
    </AppLayout>
  )
}

export default MyPets
