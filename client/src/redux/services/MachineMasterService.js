import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { MACHINE_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

// The oil leakage sheet lists every machine, so refresh it whenever a machine changes.
const refreshOilLeakage = async (_arg, { dispatch, queryFulfilled }) => {
  try {
    await queryFulfilled;
    dispatch(machineOilLeakageApi.util.invalidateTags(["MachineOilLeakage"]));
  } catch {
    // The mutation failed; nothing to refresh.
  }
};

const machineMasterApi = createApi({
  reducerPath: "machineMaster",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
  }),
  tagTypes: ["Machine"],
  endpoints: (builder) => ({
    getMachine: builder.query({
      query: ({ params, searchParams }) => {
        if (searchParams) {
          return {
            url: MACHINE_API + "/search/" + searchParams,
            method: "GET",
            headers: {
              "Content-type": "application/json; charset=UTF-8",
            },
            params
          };
        }
        return {
          url: MACHINE_API,
          method: "GET",
          headers: {
            "Content-type": "application/json; charset=UTF-8",
          },
          params
        };
      },
      providesTags: ["Machine"],
    }),
    getMachineById: builder.query({
      query: (id) => {
        return {
          url: `${MACHINE_API}/${id}`,
          method: "GET",
          headers: {
            "Content-type": "application/json; charset=UTF-8",
          },
        };
      },
      providesTags: ["Machine"],
    }),
    addMachine: builder.mutation({
      query: (payload) => ({
        url: MACHINE_API,
        method: "POST",
        body: payload,
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
      }),
      invalidatesTags: ["Machine"],
      onQueryStarted: refreshOilLeakage,
    }),
    updateMachine: builder.mutation({
      query: (payload) => {
        const { id, ...body } = payload;
        return {
          url: `${MACHINE_API}/${id}`,
          method: "PUT",
          body,
        };
      },
      invalidatesTags: ["Machine"],
      onQueryStarted: refreshOilLeakage,
    }),
    deleteMachine: builder.mutation({
      query: (id) => ({
        url: `${MACHINE_API}/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Machine"],
      onQueryStarted: refreshOilLeakage,
    }),
  }),
});

export const {
  useGetMachineQuery,
  useGetMachineByIdQuery,
  useAddMachineMutation,
  useUpdateMachineMutation,
  useDeleteMachineMutation,
} = machineMasterApi;

export default machineMasterApi;
