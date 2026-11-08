'use client'
import {SystemPage} from '@/components/SystemMessages'
export default function ErrorPage({retry}:{retry:()=>void}){return <SystemPage kind="error" retry={retry}/>}
