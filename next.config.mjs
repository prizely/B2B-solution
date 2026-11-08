import { withPayload } from '@payloadcms/next/withPayload'
export default withPayload({ poweredByHeader: false, devIndicators: false, experimental: { serverActions: { bodySizeLimit: '11mb' } }, serverExternalPackages: ['sharp'] })
