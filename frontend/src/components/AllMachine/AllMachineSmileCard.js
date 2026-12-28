import React, { useEffect, useState, useMemo, Fragment } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import AllMachineSmileCardDetails from "./AllMachineCardDetails";
import axios from "axios";
import { toast } from "react-toastify";
import SmileCardModify from "../SmileCardModify";
import JudgementHistoryModel from "../JudgementHistoryModel";

export default function AllMachineSmileCard() {
  const [modify, setModify] = useState(false);
  const [image, setImage] = useState(null);
  const [showJudgementHistoryModel, setShowJudgementHistoryModel] = useState(false);
  const reduxProcessData = useSelector((state) => state.processData.processData);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlProcessNo = searchParams.get("processNo");

  const processData = useMemo(() => {
    if (
      location.state?.processData &&
      Array.isArray(location.state.processData) &&
      location.state.processData.length > 0 &&
      (!urlProcessNo || !location.state.processNo || location.state.processNo === urlProcessNo)
    ) {
      return location.state.processData;
    }
    if (
      window.history.state?.processData &&
      Array.isArray(window.history.state.processData) &&
      window.history.state.processData.length > 0 &&
      (!urlProcessNo || !window.history.state.processNo || window.history.state.processNo === urlProcessNo)
    ) {
      return window.history.state.processData;
    }
    if (Array.isArray(reduxProcessData) && reduxProcessData.length > 0) {
      return reduxProcessData;
    }
    try {
      const storedProcessNo = sessionStorage.getItem("tbm_allMachine_processNo");
      const stored = sessionStorage.getItem("tbm_allMachine_processData");
      if (stored && (!urlProcessNo || !storedProcessNo || storedProcessNo === urlProcessNo)) {
        return JSON.parse(stored);
      }
    } catch (e) {}
    return [];
  }, [location.state, reduxProcessData, urlProcessNo]);

  const urlPage = parseInt(searchParams.get("page"), 10);
  const initialPage = (!isNaN(urlPage) && urlPage > 0) ? urlPage : 1;
  const [page, setPage] = useState(initialPage);
  const [list, setList] = useState();

  // Sync state with URL search parameters
  useEffect(() => {
    const p = parseInt(searchParams.get("page"), 10);
    if (!isNaN(p) && p > 0 && p !== page) {
      setPage(p);
    }
  }, [searchParams]);

  // Handle popstate for back button
  useEffect(() => {
    const handlePopState = (e) => {
      const statePage = e.state?.page;
      const params = new URLSearchParams(window.location.search);
      const paramPage = parseInt(params.get("page"), 10);
      const target = statePage || (!isNaN(paramPage) && paramPage > 0 ? paramPage : 1);
      setPage(target);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Ensure history has page state
  useEffect(() => {
    const currentState = window.history.state || {};
    if (currentState.page !== page || !currentState.processData) {
      window.history.replaceState(
        { ...currentState, page, processData, processNo: urlProcessNo || currentState.processNo },
        "",
        window.location.href
      );
    }
  }, [page, processData, urlProcessNo]);

  const idIndex = page - 1;

  const getMachineById = async () => {
    if (!processData[idIndex] || !processData[idIndex].id) {
      setList(undefined);
      return;
    }
    try {
      setList(undefined);
      const response = await axios.get(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/machine/${processData[idIndex].id}`
      );
      let data = response.data;
      setList(data.data);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    getMachineById();
  }, [page, modify, processData, location.key]);

  const changePage = () => {
    if (page < counts) {
      const nextPage = page + 1;
      setPage(nextPage);
      const newParams = new URLSearchParams(location.search);
      newParams.set("page", String(nextPage));
      window.history.replaceState(
        { ...(window.history.state || {}), page: nextPage, processData },
        "",
        `${location.pathname}?${newParams.toString()}`
      );
    }
  };

  const changePageMinus = () => {
    if (page > 1) {
      const prevPage = page - 1;
      setPage(prevPage);
      const newParams = new URLSearchParams(location.search);
      newParams.set("page", String(prevPage));
      window.history.replaceState(
        { ...(window.history.state || {}), page: prevPage, processData },
        "",
        `${location.pathname}?${newParams.toString()}`
      );
    }
  };

  const auth = useSelector((state) => state.auth);
  const level = auth.user ? auth.user.level : 0;
  const roleStr = String(auth.user?.role || "").trim().toLowerCase();
  const canDeleteCard = roleStr === "am" || (roleStr !== "admin" && level >= 40 && level < 100);

  const counts = processData.length;

  let disabledPrevious = page < 2 ? "disabled" : null;
  let disabledNext = page < counts ? null : "disabled";

  const modifyHandler = () => {
    setModify(!modify);
  };

  const deleteItem = (itemId) => {
    axios
      .delete(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/head/delete/${itemId}`
      )
      .then((result) => {
        toast.success("deleted check item ");
        setTimeout(() => {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            window.location.href = "/allMachine";
          }
        }, 1000);
      })
      .catch((err) => {
        toast.error("error deleting check item ");
      });
  };

  const deleteConfirmation = () => {
    if (window.confirm("Are you sure you want to Delete this item?")) {
      deleteItem(list._id);
    } else {
      // Do nothing!
    }
  };

  return (
    <Fragment>
      <div className="d-flex flex-wrap my-2">
        <div className="d-flex allign-middle">
          <button
            className={`btn btn-sm btn-info mx-2 ${disabledPrevious} `}
            onClick={changePageMinus}
          >
            <i
              className="bi bi-arrow-left-circle-fill px-1"
              style={{ fontSize: "1.1rem", color: "dark" }}
            ></i>{" "}
            {`Previous Page`}
          </button>
          <p>
            Page {page} of {counts}
          </p>
          <button
            className={`btn btn-sm btn-info mx-2 ${disabledNext}`}
            onClick={changePage}
          >
            {`Next page`}
            <i
              className="bi bi-arrow-right-circle-fill px-1"
              style={{ fontSize: "1.1rem", color: "dark" }}
            ></i>
          </button>
        </div>


        {level >= 10 && (
          <button className="btn btn-warning mx-2" onClick={modifyHandler}>
            <i
              className="bi bi-pencil"
              style={{ fontSize: "1rem", color: "dark" }}
            ></i>
            {modify ? " Back" : " Modify"}
          </button>
        )}

        {canDeleteCard && (
          <button
            className="btn btn-danger"
            onClick={deleteConfirmation}
            // data-toggle="tooltip"
            // data-placement="top"
            title="Delete the entry"
          >
            <i
              className="bi bi-trash"
              style={{ fontSize: "1.3rem", color: "white" }}
            ></i>
            Delete
          </button>
        )}

        <button
          type="button"
          className="btn btn-success mx-2"
          onClick={() => setShowJudgementHistoryModel(true)}
          disabled={!list?._id}
          title="History"
        >
          Judgement History
        </button>
      </div>
      {modify ? (
        <SmileCardModify
          key={list?._id || "all-machine-modify"}
          list={list}
          image={image}
          setImage={setImage}
          onSaved={getMachineById}
        />
      ) : list ? (
        <AllMachineSmileCardDetails key={list._id} list={list} />
      ) : (
        <div>No data found</div>
      )}
      {showJudgementHistoryModel && list?._id && (
        <JudgementHistoryModel
          showModal={showJudgementHistoryModel}
          setShowModal={setShowJudgementHistoryModel}
          checkItem={list._id}
        />
      )}
    </Fragment>
  );
}
