import { MEASUREMENT_CHECK_REPORT_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// Measurement Check Report: a header (style, colour, order details, stage) plus its sizes and measurement points.
//
// Injected into the Machine Oil Leakage API, like the other QC reports: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const measurementCheckReportApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["MeasurementCheckReport"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId, branchId } -> list rows { id, reportDate, stage, styleNo, colour, orderNo, sizes, pointCount, outOfTolerance }
      getMeasurementCheckReports: builder.query({
        query: ({ params } = {}) => ({
          url: MEASUREMENT_CHECK_REPORT_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["MeasurementCheckReport"],
      }),
      // one report: { ...header, companyName, sizes: ["S", ...], points: [{ description, tolerance, values: [{ sizeNo, spec, readings }] }] }
      getMeasurementCheckReportById: builder.query({
        query: (id) => ({
          url: `${MEASUREMENT_CHECK_REPORT_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["MeasurementCheckReport"],
      }),
      // params: { companyId, styleNo, excludeId } -> sizes, points, tolerances and specs of the style's latest report (or null)
      getMeasurementCheckTemplate: builder.query({
        query: ({ params }) => ({
          url: `${MEASUREMENT_CHECK_REPORT_API}/template`,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["MeasurementCheckReport"],
      }),
      addMeasurementCheckReport: builder.mutation({
        query: (payload) => ({
          url: MEASUREMENT_CHECK_REPORT_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["MeasurementCheckReport"],
      }),
      updateMeasurementCheckReport: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${MEASUREMENT_CHECK_REPORT_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["MeasurementCheckReport"],
      }),
      deleteMeasurementCheckReport: builder.mutation({
        query: (id) => ({
          url: `${MEASUREMENT_CHECK_REPORT_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["MeasurementCheckReport"],
      }),
    }),
  });

export const {
  useGetMeasurementCheckReportsQuery,
  useGetMeasurementCheckReportByIdQuery,
  useLazyGetMeasurementCheckTemplateQuery,
  useAddMeasurementCheckReportMutation,
  useUpdateMeasurementCheckReportMutation,
  useDeleteMeasurementCheckReportMutation,
} = measurementCheckReportApi;

export default measurementCheckReportApi;
