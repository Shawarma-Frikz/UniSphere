import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type { CourseMaterialResponse } from '../types/api';

export const courseMaterialQueryKeys = {
  offering: (offeringId: string) =>
    ['course-materials', offeringId] as const,
};

export async function fetchOfferingMaterials(
  offeringId: string,
  signal?: AbortSignal,
): Promise<CourseMaterialResponse[]> {
  try {
    const response = await apiClient.get<CourseMaterialResponse[]>(
      API_ENDPOINTS.communication.offeringMaterials(offeringId),
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function downloadCourseMaterial(
  materialId: string,
  filename: string,
): Promise<void> {
  try {
    const response = await apiClient.get<Blob>(
      API_ENDPOINTS.communication.materialDownload(materialId),
      { responseType: 'blob' },
    );
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    throw normalizeApiError(error);
  }
}
