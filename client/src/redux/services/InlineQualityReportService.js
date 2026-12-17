import { INLINE_QUALITY_REPORT_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// Inline Quality 7 Point Report: a header plus its machine / operator / operation rows.
//
// These endpoints are injected into the Machine Oil Leakage API (the other sheet-style report) instead of
// being a slice of their own: every createApi slice adds a reducer and a middleware to the store, and the
// store already holds ~48 of them. One more makes the first dispatch nest deeper than the JS call stack
// allows (RangeError: Maximum call stack size exceeded), so new slices should be avoided.
const inlineQualityReportApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["InlineQualityReport"] })
  .injectEndpoints({
  endpoints: (builder) => ({
    // params: { companyId } -> list rows { id, reportDate, product, buyerName, style, colour, ... }
    getInlineQualityReports: builder.query({
      query: ({ params } = {}) => ({
        url: INLINE_QUALITY_REPORT_API,
        method: "GET",
        headers: jsonHeaders,
        params,
      }),
      providesTags: ["InlineQualityReport"],
    }),
    // one report with its rows: { ...header, rows: [{ ..., slots: { 1: defectId, ... } }] }
    getInlineQualityReportById: builder.query({
      query: (id) => ({
        url: `${INLINE_QUALITY_REPORT_API}/${id}`,
        method: "GET",
        headers: jsonHeaders,
      }),
      providesTags: ["InlineQualityReport"],
    }),
    addInlineQualityReport: builder.mutation({
      query: (payload) => ({
        url: INLINE_QUALITY_REPORT_API,
        method: "POST",
        body: payload,
        headers: jsonHeaders,
      }),
      invalidatesTags: ["InlineQualityReport"],
    }),
    updateInlineQualityReport: builder.mutation({
      query: (payload) => {
        const { id, ...body } = payload;
        return {
          url: `${INLINE_QUALITY_REPORT_API}/${id}`,
          method: "PUT",
          body,
          headers: jsonHeaders,
        };
      },
      invalidatesTags: ["InlineQualityReport"],
    }),
    deleteInlineQualityReport: builder.mutation({
      query: (id) => ({
        url: `${INLINE_QUALITY_REPORT_API}/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["InlineQualityReport"],
    }),
  }),
  });

export const {
  useGetInlineQualityReportsQuery,
  useGetInlineQualityReportByIdQuery,
  useAddInlineQualityReportMutation,
  useUpdateInlineQualityReportMutation,
  useDeleteInlineQualityReportMutation,
} = inlineQualityReportApi;

export default inlineQualityReportApi;
