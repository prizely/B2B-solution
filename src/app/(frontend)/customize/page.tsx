import {notFound} from 'next/navigation'
import {Customizer} from '@/components/Customizer'
export const metadata={title:'Template Studio',robots:{index:false,follow:false}}
export default function Page(){if(process.env.NODE_ENV==='production'||process.env.ENABLE_CUSTOMIZER!=='true')notFound();return <Customizer/>}
