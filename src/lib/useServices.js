import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { SERVICES } from './constants'

const FALLBACK = SERVICES.map(s => ({ ...s, icon_url: `/icons/${s.code}.png` }))

export function useServices() {
  const [services, setServices] = useState(FALLBACK)
  const reload = async () => {
    const { data, error } = await supabase
      .from('services').select('code,label,icon_url,sort_order,active')
      .eq('active', true).order('sort_order')
    if (!error && data?.length) setServices(data)
  }
  useEffect(() => { reload() }, [])
  return { services, reloadServices: reload }
}
