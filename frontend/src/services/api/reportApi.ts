import {
  reportsResponse,
  reportResponse,
  type NewReport,
  type ReportEdit,
} from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";

export type ReportFilters = {
  facilityId?: string;
  page?: number;
  mine?: boolean;
  lat?: number;
  lng?: number;
  radius?: number;
  condition?: string;
};
export type Submission = {
  id?: string;
  input: NewReport | ReportEdit;
  photo?: File;
  progress: (percentage: number) => void;
};
export const reportApi = {
  async list({ mine, ...params }: ReportFilters, signal: AbortSignal) {
    const path = mine
      ? "/users/me/reports"
      : params.radius
        ? "/reports/nearby"
        : "/reports";
    const get = async () =>
      reportsResponse.parse(
        (await http.get(path, { params: { ...params, limit: 6 }, signal }))
          .data,
      );
    return mine ? authenticated(get) : get();
  },
  async get(id: string, signal: AbortSignal) {
    return reportResponse.parse(
      (await http.get("/reports/" + encodeURIComponent(id), { signal })).data,
    ).data;
  },
  submit: ({ id, input, photo, progress }: Submission) =>
    authenticated(async () => {
      let data: Submission["input"] | FormData = input;
      if (photo) {
        data = new FormData();
        data.append("report", JSON.stringify(input));
        data.append("photo", photo);
      }
      const result = await http.request({
        url: id ? "/reports/" + id : "/reports",
        method: id ? "PATCH" : "POST",
        data,
        timeout: 45000,
        onUploadProgress: (event) => {
          if (event.total)
            progress(Math.round((100 * event.loaded) / event.total));
        },
      });
      return reportResponse.parse(result.data).data;
    }),
};
