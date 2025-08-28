// test/fixtures/dom.js
import { JSDOM } from 'jsdom';

const createDOM = (html) => new JSDOM(html).window;

const getProviderLookupPage = () => createDOM(`
    <html><body>
        <label for="p-last">Last name</label><input id="p-last" />
        <label for="p-city">City</label><input id="p-city" />
         <label for="p-state">State</label><input id="p-state" />
        <button>Search</button>
    </body></html>
`);

const getProviderManualPage = () => createDOM(`
    <html><body>
        <p>We still can't find this provider</p>
        <fieldset>
            <label>Individual provider or Provider group</label>
            <label><input type="radio" name="ptype" value="Individual Provider">Individual Provider</label>
        </fieldset>
        <label>Last name</label><input value="Berger, Ph.D" />
        <label>First name</label><input />
        <label>Tax ID</label><input />
        <label>NPI</label><input />
        <label>Address 1</label><input />
        <label>City</label><input value="Westlake Village" />
        <label>State</label><input value="CA" />
        <label>ZIP</label><input />
    </body></html>
`);

const getServiceItemsPage = (rowCount = 0) => {
    let serviceItemsHTML = '';
    for (let i = 0; i < rowCount; i++) {
        serviceItemsHTML += `
            <div>
                <label>Date of service</label><input placeholder="MM/DD/YYYY" />
            </div>
        `;
    }
    return createDOM(`
        <html><body>
            <button>Add a Service Item</button>
             <div id="service-items-panel">
                ${serviceItemsHTML}
            </div>
            <fieldset id="yes-no-prompt" style="display:none;">
                 <label>Is the new service item for the same Procedure code?</label>
                 <label><input type="radio" name="same" value="Yes">Yes</label>
                 <label><input type="radio" name="same" value="No">No</label>
            </fieldset>
        </body></html>
    `);
};