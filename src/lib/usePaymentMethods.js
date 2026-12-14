import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { PAYMENT } from './constants'

const FALLBACK = [{ id: 'fallback', label: PAYMENT.methods, number: PAYMENT.number, account_name: PAYMENT.accountName }]

export function usePaymentMethods() {
  const [methods, setMethods] = useState(FALLBACK)
  const reload = async () => {
    const { data, error } = await supabase
      .from('payment_methods').select('id,label,number,account_name,sort_order,active')
      .eq('active', true).order('sort_order')
    if (!error && data?.length) setMethods(data)
  }
  useEffect(() => { reload() }, [])
  return { methods, reloadMethods: reload }
}
