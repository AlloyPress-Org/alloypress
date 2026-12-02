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
            'House ads shown only when AdSense has no ad (unfilled or blocked). Desktop and laptop images fill the article / tool sidebar, the mobile image fills the bottom bar. One active ad is picked at random on each page view.',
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

            admin: {
                // every existing ad row stays closed; open one only when you need to edit it
                initCollapsed: true,
            },

            fields: [
                {
                    name: 'image',
                    type: 'upload',
                    relationTo: 'media',
                    required: true,
                    label: 'Desktop Image (tall screens)',
                    admin: {
                        description:
                            'Required. 456 × 1710 px WebP (quality 90+), under 150 KB. Shows as 228 × 855 in the sidebar, same width as the Share Article card. Also used on laptops and tablets when no Laptop Image is uploaded.',
                    },
                },

                {
                    name: 'laptopImage',
                    type: 'upload',
                    relationTo: 'media',
                    label: 'Laptop Image (short screens, optional)',
                    admin: {
                        description:
                            '456 × 750 px WebP (quality 90+), under 100 KB. Shows as 228 × 513 on laptops and tablets where the tall ad does not fit. Leave empty to use the Desktop Image.',
                    },
                },

                {
                    name: 'mobileImage',
                    type: 'upload',
                    relationTo: 'media',
                    label: 'Mobile Bottom Image (optional)',
                    admin: {
                        description:
                            '640 × 100 px WebP, under 40 KB. Shows as 320 × 50 in the mobile bottom bar. Leave empty to skip this ad on mobile.',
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