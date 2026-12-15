import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { LINE_MASTER} from "../../Api";
import machineMasterApi from "./MachineMasterService";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

// Machine lists show each machine's line, so refresh them whenever a line changes.
const refreshMachines = async (_arg, { dispatch, queryFulfilled }) => {
    try {
        await queryFulfilled;
        dispatch(machineMasterApi.util.invalidateTags(["Machine"]));
    } catch {
        // The mutation failed; nothing to refresh.
    }
};

const LineMasterApi = createApi({
    reducerPath: "lineMaster",
    baseQuery: fetchBaseQuery({
        baseUrl: BASE_URL,
    }),
    tagTypes: ["LineMaster"],
    endpoints: (builder) => ({
        getLineMaster: builder.query({
            query: ({ params, searchParams }) => {
                if (searchParams) {
                    return {
                        url: LINE_MASTER + "/search/" + searchParams,
                        method: "GET",
                        headers: {
                            "Content-type": "application/json; charset=UTF-8",
                        },
                        params
                    };
                }
                return {
                    url: LINE_MASTER,
                    method: "GET",
                    headers: {
                        "Content-type": "application/json; charset=UTF-8",
                    },
                    params
                };
            },
            providesTags: ["LineMaster"],
        }),
        getLineMasterById: builder.query({
            query: (id) => {
                return {
                    url: `${LINE_MASTER}/${id}`,
                    method: "GET",
                    headers: {
                        "Content-type": "application/json; charset=UTF-8",
                    },
                };
            },
            providesTags: ["LineMaster"],
        }),
        addLineMaster: builder.mutation({
            query: (payload) => ({
                url: LINE_MASTER,
                method: "POST",
                body: payload,
                headers: {
                    "Content-type": "application/json; charset=UTF-8",
                },
            }),
            invalidatesTags: ["LineMaster"],
            onQueryStarted: refreshMachines,
        }),
        updateLineMaster: builder.mutation({
            query: (payload) => {
                const { id, ...body } = payload;
                return {
                    url: `${LINE_MASTER}/${id}`,
                    method: "PUT",
                    body,
                };
            },
            invalidatesTags: ["LineMaster"],
            onQueryStarted: refreshMachines,
        }),
        deleteLineMaster: builder.mutation({
            query: (id) => ({
                url: `${LINE_MASTER}/${id}`,
                method: "DELETE",
            }),
            invalidatesTags: ["LineMaster"],
            onQueryStarted: refreshMachines,
        }),
    }),
});

export const {
    useGetLineMasterQuery,
    useGetLineMasterByIdQuery,
    useLazyGetLineMasterByIdQuery,
    useAddLineMasterMutation,
    useUpdateLineMasterMutation,
    useDeleteLineMasterMutation,
} = LineMasterApi;

export default LineMasterApi;
