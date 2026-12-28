import React, { useEffect, useState } from "react";
import axios from "axios";
import { useSelector, useDispatch } from "react-redux";
import { getCards } from "../redux/card/cardActions";
import CardRecordUpdate from "./CardRecordUpdate";
import AbnormalityImageModal from "./AbnormalityImageModal";
import { getActivePlantInfo } from "../config/plantEquipmentMaster";

function CardDoc({ item, fromDateSt, toDateSt }) {
  const { isUtilityOrFacility } = getActivePlantInfo();
  const {
    createdAt,
    line,
    processNo,
    checkItem,
    abnormality,
    cardType,
    image,

    // countermeasure,
    // spare,
    // pic,
    // targetDate,
    status,

    _id,
    pS
  } = item;

  useEffect(() => {
    console.log("itemssssss", item)
  }, [item])

  var workDetail = ""
  if (checkItem == null) {
    workDetail = ""
  }
  else {
    workDetail = checkItem.workDetail
  }

  const [showModal, setShowModal] = useState(false);
  const [showModalImage, setShowModalImage] = useState(false);

  const auth = useSelector((state) => state.auth);
  const level = auth.user ? auth.user.level : 0;
  const roleStr = String(auth.user?.role || "").trim().toLowerCase();
  const canDeleteCard = roleStr === "am" || (roleStr !== "admin" && level >= 40 && level < 100);

  const dispatch = useDispatch();
  const deleteItem = (itemId) => {
    axios
      .delete(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/card/update/${itemId}`
      )
      .then((result) => {

        dispatch(getCards(fromDateSt, toDateSt));
      })

  };

  const deleteConfirmation = () => {
    if (window.confirm("Are you sure you want to Delete this item?")) {
      deleteItem(_id);
    } else {
      // Do nothing!
    }
  };

  return (
    <tr
      className={
        status === "complete"
          ? "table-success"
          : status === "inprogress"
            ? "table-warning"
            : ""
      }
    >
      <td>{createdAt ? createdAt.slice(0, 10) : ""}</td>
      <td>{pS === "P" ? (isUtilityOrFacility ? "Inhouse" : "Maint.") : (pS === "S" ? (isUtilityOrFacility ? "Vendor" : "Prod.") : "")}</td>
      <td>{line}</td>
      <td>{processNo}</td>
      <td>{workDetail}</td>
      <td>{abnormality}</td>
      <td>
        <span className={`badge ${cardType === "red" ? "bg-danger" : "bg-light text-dark border"}`}>
          {cardType ? cardType.toUpperCase() : ""}
        </span>
      </td>
      <td>
        <span className={`badge ${
          status === "complete"
            ? "bg-success"
            : status === "inprogress"
              ? "bg-warning text-dark"
              : "bg-secondary"
        }`}>
          {status ? status.toUpperCase() : "N/A"}
        </span>
      </td>

      <td>
        <button
          className="btn btn-sm btn-outline-primary"
          onClick={() => setShowModalImage(true)}
          title="View Image"
        >
          <i className="bi bi-image me-1"></i>
          Image
        </button>
      </td>
      <td>
        {item?.abnormalityId?.m_spec?.length > 0 ? (
          item.abnormalityId.m_spec.map((specItem, index) => (
            <span key={index}>
              {specItem.m_lable || ""}
              ({specItem.m_unit || ""})
              {index < item.abnormalityId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : item?.dailyStatusId?.m_spec?.length > 0 ? (
          item.dailyStatusId.m_spec.map((specItem, index) => (
            <span key={index}>
              {specItem.m_lable || ""}
              ({specItem.m_unit || ""})
              {index < item.dailyStatusId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : ""}
      </td>

      <td>
        {item?.abnormalityId?.m_spec?.length > 0 ? (
          item.abnormalityId.m_spec.map((specItem, index) => (
            <span key={index}>
              <b>{specItem.m_criteria || ""}</b>
              {index < item.abnormalityId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : item?.dailyStatusId?.m_spec?.length > 0 ? (
          item.dailyStatusId.m_spec.map((specItem, index) => (
            <span key={index}>
              <b>{specItem.m_criteria || ""}</b>
              {index < item.dailyStatusId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : ""}
      </td>

      {/* Actual Value */}
      <td>
        {item?.abnormalityId?.m_spec?.length > 0 ? (
          item.abnormalityId.m_spec.map((specItem, index) => (
            <span key={index}>
              {specItem.m_value || 0}
              {index < item.abnormalityId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : item?.dailyStatusId?.m_spec?.length > 0 ? (
          item.dailyStatusId.m_spec.map((specItem, index) => (
            <span key={index}>
              {specItem.m_value || 0}
              {index < item.dailyStatusId.m_spec.length - 1 && ' '}
              <br />
            </span>
          ))
        ) : ""}
      </td>

      <td>
        {canDeleteCard ? (
          <button
            className="btn btn-sm btn-outline-danger"
            onClick={deleteConfirmation}
            title="Delete the entry"
          >
            <i className="bi bi-trash me-1"></i> Delete
          </button>
        ) : (
          <span className="text-muted small">-</span>
        )}
      </td>
      <td>
        {level >= 30 ? (
          <button
            className="btn btn-sm btn-outline-warning text-dark"
            title="Update the entry"
            onClick={() => setShowModal(true)}
          >
            <i className="bi bi-pencil-square me-1"></i> Update
          </button>
        ) : (
          <span className="text-muted small">-</span>
        )}
      </td>

      {showModal ? (
        <CardRecordUpdate
          showModal={showModal}
          setShowModal={setShowModal}
          id={_id}
          checkItem={checkItem._id}
          line={line}
          processNo={processNo}
          workDetail={workDetail}
          abnormality={abnormality}
          cardType={cardType}
          image={image}
          // countermeasure={countermeasure}
          // spare={spare}
          // pic={pic}
          // targetDate={targetDate}
          status={status}
          fromDateSt={fromDateSt}
          toDateSt={toDateSt}
        />
      ) : null}
      {showModalImage ? (
        <AbnormalityImageModal
          showModal={showModalImage}
          setShowModal={setShowModalImage}
          image={image}
        />
      ) : null}
    </tr>
  );
}

export default CardDoc;
