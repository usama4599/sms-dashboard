import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { getService, getCountry } from '../lib/constants'

export default function PhoneNumberRow({ phoneNumber, onDeleted }) {
  // ── Existing delete state (unchanged) ─────────────────────────────────────
  const [deleting,   setDeleting]   = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [confirming, setConfirming]  = useState(false)

  // ── New: edit-price state (available rows only) ───────────────────────────
  const [currentCost,    setCurrentCost]    = useState(phoneNumber.cost)
  const [isEditingPrice, setIsEditingPrice] = useState(false)
  const [editCost,       setEditCost]       = useState('')
  const [savingPrice,    setSavingPrice]    = useState(false)
  const [priceMsg,       setPriceMsg]       = useState(null) // { text, type }

  // ── Derived flags ─────────────────────────────────────────────────────────
  const isClaimed       = phoneNumber.status === 'claimed'
  const isDeletedByUser = phoneNumber.status === 'deleted_by_user'
  const isAvailable     = phoneNumber.status === 'available'

  const country = getCountry(phoneNumber.country)
  const service = getService(phoneNumber.service)

  // ── Delete (existing logic — unchanged) ───────────────────────────────────
  const handleDelete = async () => {
    if (!confirming) {
      setConfirming(true)
      setTimeout(() => setConfirming(false), 3000)
      return
    }
    setDeleteError('')
    setDeleting(true)
    try {
      const { error: deleteError } = await supabase
        .from('phone_numbers')
        .delete()
        .eq('id', phoneNumber.id)
      if (deleteError) throw deleteError
      onDeleted?.(phoneNumber.id)
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete number')
      setDeleting(false)
      setConfirming(false)
    }
  }

  // ── Edit Price ─────────────────────────────────────────────────────────────
  const handleOpenEdit = () => {
    setEditCost(String(currentCost))
    setPriceMsg(null)
    setIsEditingPrice(true)
  }

  const handleCancelEdit = () => {
    setIsEditingPrice(false)
    setPriceMsg(null)
  }

  const handleSavePrice = async () => {
    const parsed = parseInt(editCost, 10)
    if (isNaN(parsed) || parsed <= 0) {
      setPriceMsg({ text: 'Enter a valid positive number.', type: 'error' })
      return
    }

    setSavingPrice(true)
    try {
      const { error: updateError } = await supabase
        .from('phone_numbers')
        .update({ cost: parsed })
        .eq('id', phoneNumber.id)

      if (updateError) throw updateError

      // Update local display immediately — no parent re-fetch needed.
      setCurrentCost(parsed)
      setIsEditingPrice(false)
      setPriceMsg({ text: `Price updated to ${parsed} credit${parsed !== 1 ? 's' : ''}.`, type: 'success' })
      setTimeout(() => setPriceMsg(null), 2500)
    } catch (err) {
      setPriceMsg({ text: err.message || 'Failed to update price.', type: 'error' })
    } finally {
      setSavingPrice(false)
    }
  }

  // ── Deleted-at timestamp (existing) ──────────────────────────────────────
  const deletedAtFormatted = phoneNumber.deleted_at
    ? new Date(phoneNumber.deleted_at).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : null

  return (
    <tr>
      {/* Number */}
      <td>
        <span className="font-medium text-white tracking-wide">
          {phoneNumber.number}
        </span>
      </td>

      {/* Service */}
      <td>
        <span className="badge-primary">{service.label}</span>
      </td>

      {/* Country */}
      <td>
        <span className="badge-muted">{country.flag} {country.label}</span>
      </td>

      {/* Cost — editable for Available rows only */}
      <td>
        <div className="flex flex-col gap-1.5">
          {isEditingPrice ? (
            /* ── Inline edit form ────────────────────────────────────────── */
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="number"
                min="1"
                value={editCost}
                onChange={e => setEditCost(e.target.value)}
                disabled={savingPrice}
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter')  handleSavePrice()
                  if (e.key === 'Escape') handleCancelEdit()
                }}
                className="input-field !py-1 !px-2 w-20 text-sm"
              />
              <button
                onClick={handleSavePrice}
                disabled={savingPrice}
                className="btn-success !px-2.5 !py-1 text-xs"
              >
                {savingPrice ? '…' : 'Save'}
              </button>
              <button
                onClick={handleCancelEdit}
                disabled={savingPrice}
                className="btn-secondary !px-2.5 !py-1 text-xs"
              >
                Cancel
              </button>
            </div>
          ) : (
            /* ── Read-only display + pencil for Available rows ───────────── */
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-white">{currentCost}</span>
              <span className="text-muted text-xs">
                credit{currentCost !== 1 ? 's' : ''}
              </span>

              {/* Pencil icon — ONLY shown for Available numbers */}
              {isAvailable && (
                <button
                  onClick={handleOpenEdit}
                  title="Edit price"
                  className="
                    ml-0.5 p-1 rounded
                    text-muted hover:text-white hover:bg-surface-light
                    transition-colors duration-150
                    focus:outline-none focus:ring-1 focus:ring-primary/50
                  "
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
              )}
            </div>
          )}

          {/* Price-edit feedback (success or error) */}
          {priceMsg && (
            <span className={`text-xs ${priceMsg.type === 'error' ? 'text-danger' : 'text-success'}`}>
              {priceMsg.text}
            </span>
          )}
        </div>
      </td>

      {/* Status (existing — unchanged) */}
      <td>
        {isDeletedByUser ? (
          <div className="space-y-0.5">
            <span className="badge bg-warning/10 text-warning border border-warning/20">
              Deleted by User
            </span>
            {phoneNumber.deleted_by_user_id && (
              <p className="text-xs text-muted">ID: {phoneNumber.deleted_by_user_id.slice(0, 8)}…</p>
            )}
            {deletedAtFormatted && (
              <p className="text-xs text-muted">{deletedAtFormatted}</p>
            )}
          </div>
        ) : isClaimed ? (
          <span className="badge-danger">Claimed</span>
        ) : (
          <span className="badge-success">Available</span>
        )}
      </td>

      {/* Added date (existing — unchanged) */}
      <td>
        <span className="text-muted text-xs">
          {new Date(phoneNumber.created_at).toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
          })}
        </span>
      </td>

      {/* Admin delete (existing — unchanged) */}
      <td>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className={
            confirming
              ? 'btn-danger !bg-danger !text-white'
              : 'btn-danger !px-2.5 !py-1.5 text-xs'
          }
          title={
            isClaimed       ? 'This number is currently claimed by a user' :
            isDeletedByUser ? 'This number was deleted by a user' :
                              'Delete this number'
          }
        >
          {deleting ? 'Deleting...' : confirming ? 'Click again to confirm' : 'Delete'}
        </button>
        {deleteError && <p className="text-danger text-xs mt-1.5">{deleteError}</p>}
      </td>
    </tr>
  )
}