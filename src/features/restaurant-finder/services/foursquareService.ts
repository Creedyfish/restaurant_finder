import { fsqApiResponseSchema } from '../schema/fsqApiResponse'
import { handleFoursquareError } from '../lib/errors/foursquareError'

const FOURSQUARE_SERVICE_KEY = process.env.FOURSQUARE_API_KEY
const PLACES_API_VERSION = '2025-06-17'

/**
 * Fetches restaurant data from the Foursquare Places API.
 *
 * Documentation: https://docs.foursquare.com/fsq-developers-places/
 */
export const searchRestaurants = async (
  params: URLSearchParams,
  cursor?: string | null,
) => {
  if (cursor) {
    params.append('cursor', cursor)
  }

  const url = `https://places-api.foursquare.com/places/search?${params.toString()}`

  if (!FOURSQUARE_SERVICE_KEY) {
    throw new Error(
      'FOURSQUARE_API_KEY environment variable is not set. ' +
        'Please add your Service Key to .env.local',
    )
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${FOURSQUARE_SERVICE_KEY}`,
        Accept: 'application/json',
        'X-Places-Api-Version': PLACES_API_VERSION,
      },
    })

    if (!response.ok) {
      try {
        const errorBody = await response.clone().json()

        if (response.status === 429) {
          if (errorBody.message?.includes('no API credits')) {
            throw new Error(
              'Your Foursquare API credits have been exhausted. ' +
                'Please visit https://foursquare.com/developers/orgs to add credits or enable automatic payments. ' +
                'Free tier includes $200/month in credits.',
            )
          }
          throw new Error(
            'Foursquare API rate limit exceeded. Please try again in a moment.',
          )
        } else if (response.status === 401 || response.status === 403) {
          throw new Error(
            'Invalid Foursquare Service Key. Please verify your Service API Key at ' +
              'https://foursquare.com/developers/orgs. ' +
              'Make sure to use the new Service Key format with Bearer authentication.',
          )
        } else if (response.status === 400) {
          throw new Error(
            `Bad request to Foursquare API: ${errorBody.message || 'Invalid parameters'}`,
          )
        }
      } catch (e) {
        if (
          e instanceof Error &&
          (e.message.includes('Foursquare') ||
            e.message.includes('Bad request'))
        ) {
          throw e
        }
      }

      handleFoursquareError(response)
    }

    let nextCursor = null
    const linkHeader = response.headers.get('link')

    if (linkHeader) {
      const match = linkHeader.match(/cursor=([^&>]+)/)
      nextCursor = match ? match[1] : null
    }

    const responseData = await response.json()
    const parsedData = fsqApiResponseSchema.safeParse(responseData)

    if (!parsedData.success) {
      throw new Error(
        "We couldn't retrieve restaurant information at this time. Please try again later.",
      )
    }

    return { data: parsedData.data, nextCursor }
  } catch (error) {
    throw error
  }
}
