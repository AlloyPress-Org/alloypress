import type { Access, GlobalConfig } from 'payload'

import { makeFollowModeField } from '@/collections/Posts'
import { fallbackAdsAfterChange } from '@/hooks/revalidateWeb'

const isEditorOrAdmin: Access = ({ req }) => {
    const role = req.user?.role

    return role === 'editor' || role === 'admin'
}

export const FallbackAds: GlobalConfig = {
    slug: 'fallback-ads',
    label: 'Fallback Ads',

    admin: {
        description:
            'House ads for the desktop sidebar. Shown only when AdSense has no ad (unfilled or blocked). One active ad is picked at random on each page view.',
    },

    access: {
        read: () => true,
        update: isEditorOrAdmin,
    },

    hooks: {
        afterChange: [fallbackAdsAfterChange],
    },

    fields: [
        {
            name: 'enabled',
            type: 'checkbox',
            label: 'Show fallback ads',
            defaultValue: true,
            admin: {
                description: 'Turn off to stop all fallback ads everywhere.',
            },
        },

        {
            name: 'ads',
            type: 'array',
            label: 'Ads',
            maxRows: 10,
            labels: {
                singular: 'Ad',
                plural: 'Ads',
            },

            fields: [
                {
                    name: 'image',
                    type: 'upload',
                    relationTo: 'media',
                    required: true,
                    label: 'Ad Image',
                    admin: {
                        description: '320 × 1200 px WebP, under 100 KB. Shows as 160 × 600 on the site.',
                    },
                },

                {
                    type: 'row',
                    fields: [
                        {
                            name: 'url',
                            type: 'text',
                            required: true,
                            label: 'Link URL',
                            validate: (value: string | null | undefined) => {
                                if (!value) return 'This field is required.'
                                return /^(https?:\/\/|\/)/i.test(value.trim())
                                    ? true
                                    : 'Start with https:// or / (example: /submit-your-ai-tool)'
                            },
                            admin: {
                                width: '60%',
                                description: 'Example: /submit-your-ai-tool',
                            },
                        },
                        {
                            name: 'alt',
                            type: 'text',
                            required: true,
                            label: 'Alt Text',
                            admin: { width: '40%' },
                        },
                    ],
                },

                {
                    type: 'row',
                    fields: [
                        {
                            name: 'weight',
                            type: 'number',
                            label: 'Weight',
                            defaultValue: 1,
                            min: 1,
                            max: 10,
                            admin: {
                                width: '34%',
                                description: 'Higher = shown more often. All 1 = equal.',
                            },
                        },
                        {
                            name: 'newTab',
                            type: 'checkbox',
                            label: 'Open in new tab',
                            defaultValue: true,
                            admin: { width: '33%' },
                        },
                        {
                            name: 'active',
                            type: 'checkbox',
                            label: 'Active',
                            defaultValue: true,
                            admin: { width: '33%' },
                        },
                    ],
                },

                makeFollowModeField(),
            ],
        },
    ],
}